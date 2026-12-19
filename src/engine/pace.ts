// Ritmo della partita (ciclo 3, L3): dalle battute di una mossa (beats.ts) calcola quando mostrare
// ognuna, quanto dura il turno e su quale momento avvicinare la telecamera; in più la pausa di
// riflessione del computer, proporzionata alla difficoltà della scelta.
//
// Puro: dipende solo da battute, stato e preferenze, mai dal frame rate o dall'orologio. Non è
// esportato da engine/index.ts: si carica con import() insieme a beats.ts.
import type { Beat, DecisionKind, PacedBeat, PaceOptions, PaceSpeed, StepPace } from '../contracts/cycle3';
import { GAME_PACE_SCALE } from '../contracts/cycle3';
import { actingPlayer, type Action } from './rules';
import type { GameContext, GameState } from './state';

export type { PaceOptions, StepPace };

// Fattori di base delle tre velocità animate e della modalità istantanea.
export const SPEED_FACTOR: Record<PaceSpeed, number> = { lenta: 0.6, normale: 1, veloce: 2, istantanea: Infinity };

// Un fotogramma: a velocità istantanea ogni gruppo di battute ne occupa uno.
export const FRAME_MS = 16;
// Con soli computer al tavolo tutto si accorcia (nessuno deve seguire il proprio turno).
export const BOTS_ONLY_FACTOR = 0.55;
// Movimento ridotto: le animazioni durano meno e la pedina salta invece di camminare.
export const REDUCED_FACTOR = 0.6;
export const REDUCED_MOVE_MS = 280;
// La pausa di riflessione non supera mai questo valore (nessuna attesa morta).
export const MAX_THINK_MS = 2_200;

// Momenti su cui avvicinare la telecamera, in ordine di importanza (i primi tre sono quelli di bigMoments).
const FOCUS_ORDER: Beat['type'][] = ['gameOver', 'bankrupt', 'groupComplete', 'hotel', 'project', 'landmark', 'goal', 'payment', 'auctionEnd', 'chain'];

// Durata di una battuta alla velocità scelta (prima delle riduzioni).
function baseMs(b: Beat, speed: PaceSpeed): number {
  if (speed === 'istantanea') return b.ms.instant;
  const base = speed === 'veloce' ? b.ms.fast : b.ms.normal / SPEED_FACTOR[speed];
  return base / GAME_PACE_SCALE;
}

// Tempi di ogni battuta, durata totale e momento importante. "think" = pausa prima della mossa
// (di solito thinkTime(state, action, opts)).
export function paceStep(beats: readonly Beat[], opts: PaceOptions, think = 0): StepPace {
  const out: PacedBeat[] = [];
  const thinkMs = opts.replay || opts.speed === 'istantanea' ? 0 : Math.max(0, Math.min(think, MAX_THINK_MS));
  let at = thinkMs;
  let group = 0;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (opts.speed === 'istantanea') {
      // raggruppamento: le battute piccole e normali vicine nello stesso fotogramma, ogni battuta grande da sola
      if (i > 0 && (b.weight === 'big' || beats[i - 1].weight === 'big')) group++;
      out.push({ beat: b, at, ms: 0, skipped: b.weight !== 'big', group });
      continue;
    }
    // a velocità veloce le battute piccole non si animano (lo stato finale le mostra comunque)
    const skipped = opts.speed === 'veloce' && b.weight === 'small';
    let ms = skipped ? 0 : baseMs(b, opts.speed);
    if (opts.onlyBots) ms *= BOTS_ONLY_FACTOR;
    if (opts.reducedMotion) ms = b.type === 'move' ? Math.min(ms, REDUCED_MOVE_MS) : ms * REDUCED_FACTOR;
    ms = Math.round(ms);
    // il pagamento di un acquisto, di una casa o di uno scambio parte insieme alla sua battuta
    // (timbro e monete insieme): stesso gruppo, nessun tempo in più se non dura di più
    const prevOut = out[out.length - 1];
    // serie di battute uguali (caselle che passano di mano, pagamenti dello stesso tipo): a cascata
    if (prevOut && cascades(b, prevOut.beat)) {
      const start = prevOut.at + Math.round(CASCADE_MS / GAME_PACE_SCALE);
      out.push({ beat: b, at: start, ms, skipped, group: prevOut.group });
      at = Math.max(at, start + ms);
      continue;
    }
    // la pedina parte mentre i dadi si fermano
    if (prevOut && b.type === 'move' && prevOut.beat.type === 'dice' && !prevOut.skipped) {
      const start = prevOut.at + Math.round(prevOut.ms * DICE_OVERLAP);
      out.push({ beat: b, at: start, ms, skipped, group: group++ });
      at = Math.max(at, start + ms);
      continue;
    }
    if (prevOut && attached(b, prevOut.beat)) {
      const start = prevOut.at;
      out.push({ beat: b, at: start, ms, skipped, group: prevOut.group });
      at = Math.max(at, start + ms);
      continue;
    }
    out.push({ beat: b, at, ms, skipped, group: group++ });
    at += ms;
  }
  const total = opts.speed === 'istantanea' ? (beats.length ? (group + 1) * FRAME_MS : 0) : at;
  return { beats: out, think: thinkMs, total, focus: focusOf(beats) };
}

// Pagamenti che accompagnano la battuta precedente invece di seguirla.
const ATTACHED: Partial<Record<Beat['type'], string[]>> = {
  buy: ['purchase'],
  auctionEnd: ['auction'],
  build: ['build'],
  sell: ['sell'],
  mortgage: ['mortgage'],
  unmortgage: ['unmortgage'],
  share: ['share'],
  landmark: ['landmark'],
  loan: ['loan'],
  project: ['project'],
  chain: ['chain'],
  goal: ['goal'],
  bankrupt: ['bankruptcy', 'interest'],
  trade: ['trade'],
  payment: ['trade', 'card', 'dividend'],
  card: ['card'],
};
// Battute della stessa serie: partono a distanza di CASCADE_MS l'una dall'altra.
export const CASCADE_MS = 90;
// La pedina parte quando i dadi hanno fatto il 60% della loro animazione.
export const DICE_OVERLAP = 0.6;
function cascades(b: Beat, before: Beat): boolean {
  if (b.type !== before.type) return false;
  if (b.type === 'payment') return b.reason === before.reason && b.reason !== 'rent' && b.reason !== 'salary';
  return b.type === 'transfer' || b.type === 'project' || b.type === 'groupComplete' || b.type === 'hotel';
}

function attached(b: Beat, before: Beat): boolean {
  if (b.type !== 'payment' || !b.reason) return false;
  if (before.type === 'payment' && before.reason !== b.reason) return false;
  return ATTACHED[before.type]?.includes(b.reason) ?? false;
}

// Indice della battuta su cui avvicinare la telecamera (null = nessun momento importante).
export function focusOf(beats: readonly Beat[]): number | null {
  let best: number | null = null;
  let rank = Infinity;
  beats.forEach((b, i) => {
    if (b.weight !== 'big') return;
    const r = FOCUS_ORDER.indexOf(b.type);
    const score = r < 0 ? FOCUS_ORDER.length : r;
    if (score < rank) {
      rank = score;
      best = i;
    }
  });
  return best;
}

// Che scelta sta facendo chi agisce.
export function decisionKind(state: GameState, action: Action): DecisionKind {
  const me = state.players[actingPlayer(state)];
  switch (action.type) {
    case 'roll':
      return me?.inJail ? 'jail' : 'roll';
    case 'payJailFine':
    case 'useJailCard':
      return 'jail';
    case 'buy':
    case 'decline':
      return 'buy';
    case 'bid':
    case 'secretBid':
    case 'pass':
      return 'auction';
    case 'build':
    case 'buildLandmark':
    case 'buyShare':
    case 'unmortgage':
      return 'build';
    case 'sell':
    case 'mortgage':
    case 'sellShare':
    case 'sellLandmark':
    case 'takeLoan':
    case 'bankrupt':
      return me && me.money < 0 ? 'debt' : 'build';
    case 'proposeTrade':
      return 'trade';
    case 'acceptTrade':
    case 'rejectTrade':
    case 'counterTrade':
      return 'tradeAnswer';
    case 'chooseCard':
    case 'chooseMortgage':
      return 'card';
    case 'chooseChain':
      return 'chain';
    case 'contributeProject':
      return 'project';
    case 'endTurn':
      return 'endTurn';
    default:
      return 'other';
  }
}

// Pausa di base (velocità normale, ms) per ogni tipo di scelta.
export const THINK_MS: Record<DecisionKind, number> = {
  roll: 180,
  jail: 700,
  buy: 420,
  auction: 160,
  build: 600,
  trade: 1000,
  tradeAnswer: 900,
  card: 900,
  chain: 1000,
  project: 800,
  debt: 450,
  endTurn: 140,
  other: 400,
};

// Mosse in serie (case, ipoteche, vendite): dopo la prima la pausa è breve.
const SERIES_KEYS = new Set(['log.builds', 'log.mortgages', 'log.sellsHouse', 'log.unmortgages', 'log.buysShare', 'log.sellsShare']);
export const SERIES_MS = 160;

// Pausa di riflessione del computer prima di "action", in ms. 0 per le persone e nei replay.
// "ctx" (facoltativo) serve a pesare il prezzo di un acquisto.
// Più la scelta pesa (prezzo vicino ai contanti, offerta alta in asta, scambio grande) più è lunga.
export function thinkTime(state: GameState, action: Action, opts: PaceOptions, ctx?: GameContext): number {
  if (opts.replay || opts.speed === 'istantanea') return 0;
  const me = state.players[actingPlayer(state)];
  if (!me?.isBot) return 0;
  const kind = decisionKind(state, action);
  let ms = THINK_MS[kind];
  // la seconda casa di fila (o la seconda ipoteca per pagare un debito) è una scelta già fatta
  const last = state.log[state.log.length - 1];
  if ((kind === 'build' || kind === 'debt') && typeof last === 'object' && last && SERIES_KEYS.has(String(last.k)) && last.p?.name === me.name) ms = SERIES_MS;
  const cash = Math.max(me.money, 1);
  if (kind === 'buy' && ctx) {
    // spendere una parte grossa dei contanti fa pensare di più
    const space = ctx.board.spaces[me.position];
    if (space && 'price' in space) ms *= 1 + Math.min(0.8, space.price / cash);
  }
  if (kind === 'auction' && state.auction) ms *= 1 + Math.min(0.8, state.auction.highestBid / cash);
  if (kind === 'trade' && action.type === 'proposeTrade') {
    const size = action.offer.give.spaces.length + action.offer.get.spaces.length + (action.offer.give.money + action.offer.get.money > 0 ? 1 : 0);
    ms *= 1 + Math.min(0.6, size * 0.15);
  }
  if (kind === 'build' && me.money < 300) ms *= 1.3;
  ms /= SPEED_FACTOR[opts.speed] * GAME_PACE_SCALE;
  if (opts.onlyBots) ms *= BOTS_ONLY_FACTOR;
  if (opts.reducedMotion) ms *= 0.8;
  return Math.round(Math.min(ms, MAX_THINK_MS));
}
