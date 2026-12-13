// Dati per i grafici di fine partita e per il replay automatico dei momenti decisivi.
// Modulo puro: legge gli stati che il replay sa già ricostruire, non li modifica, non estrae
// numeri a caso e non tiene una seconda copia di ogni stato (scorre le mosse una alla volta).
// Codex disegna grafici, montaggio e telecamera; qui ci sono solo i numeri.
import { applyAction, netWorth, ownsWholeGroup, type Action, type GameContext, type GameState } from '../engine';

// Un punto del grafico: inizio di un giro (più lo stato iniziale e quello finale).
export interface SeriesPoint {
  round: number;
  // indice dello stato: 0 = stato iniziale, n = dopo la mossa n-1 (vedi KeyMoment.move)
  state: number;
  // contanti e patrimonio per giocatore (0 per chi è fallito)
  cash: number[];
  worth: number[];
}

export const MOMENT_TYPES = ['bigRent', 'overtake', 'groupCompleted', 'auctionWon', 'bankrupt', 'victory'] as const;
export type MomentType = (typeof MOMENT_TYPES)[number];

// Un momento decisivo.
export interface KeyMoment {
  // indice della mossa nel registro (0 = prima azione); lo stato dopo la mossa è states[move + 1]
  move: number;
  round: number;
  type: MomentType;
  // giocatori coinvolti: chi vive il momento per primo (chi paga, chi passa in testa, chi
  // completa, chi vince l'asta, chi fallisce, chi vince), poi l'eventuale altro
  players: number[];
  spaceId?: string;
  group?: string;
  amount?: number;
  // importanza usata per la scelta (più alta = più importante)
  score: number;
}

export interface MatchAnalysis {
  players: number;
  // andamento per giro
  series: SeriesPoint[];
  // al massimo MAX_MOMENTS momenti, in ordine di mossa
  moments: KeyMoment[];
  // mosse lette e false se il registro si interrompe prima (salvataggio vecchio o rovinato)
  moves: number;
  complete: boolean;
}

export const MAX_MOMENTS = 5;
// Affitto da cui un pagamento conta come "grande".
export const BIG_RENT_MOMENT = 200;
// I sorpassi dei primi giri non contano (all'inizio la testa cambia di continuo).
export const OVERTAKE_FROM_ROUND = 3;

export interface AnalysisOptions {
  maxMoments?: number;
  bigRent?: number;
}

const ORDER: Record<MomentType, number> = { victory: 0, bankrupt: 1, groupCompleted: 2, bigRent: 3, auctionWon: 4, overtake: 5 };

function point(s: GameState, ctx: GameContext, index: number): SeriesPoint {
  return {
    round: s.round ?? 1,
    state: index,
    cash: s.players.map((p) => (p.bankrupt ? 0 : p.money)),
    worth: s.players.map((p) => (p.bankrupt ? 0 : netWorth(s, ctx, p.id))),
  };
}

function leader(worth: number[], s: GameState): number | null {
  let best: number | null = null;
  for (let i = 0; i < worth.length; i++) {
    if (s.players[i]?.bankrupt) continue;
    if (best === null || worth[i] > worth[best]) best = i;
  }
  return best;
}

// Momenti di una singola mossa (prima → dopo).
function momentsOf(prev: GameState, next: GameState, action: Action, move: number, ctx: GameContext, prevWorth: number[], nextWorth: number[], bigRent: number): KeyMoment[] {
  const out: KeyMoment[] = [];
  const round = next.round ?? 1;
  // grandi affitti (dalle statistiche del motore, che i salvataggi vecchi possono non avere)
  for (const p of next.players) {
    const paid = (next.stats?.[p.id]?.rentPaid ?? 0) - (prev.stats?.[p.id]?.rentPaid ?? 0);
    if (paid < bigRent) continue;
    const to = next.players.find((q) => q.id !== p.id && (next.stats?.[q.id]?.rentReceived ?? 0) > (prev.stats?.[q.id]?.rentReceived ?? 0));
    const spaceId = ctx.board.spaces[p.position]?.id;
    out.push({ move, round, type: 'bigRent', players: to ? [p.id, to.id] : [p.id], ...(spaceId ? { spaceId } : {}), amount: paid, score: 2 + paid / 100 });
  }
  // quartieri completati
  for (const g of ctx.board.groups) {
    for (const p of next.players) {
      if (p.bankrupt || !ownsWholeGroup(next, ctx, p.id, g.id) || ownsWholeGroup(prev, ctx, p.id, g.id)) continue;
      const gained = ctx.board.spaces.find((sp) => sp.type === 'property' && sp.group === g.id && prev.ownership[sp.id]?.owner !== p.id);
      out.push({ move, round, type: 'groupCompleted', players: [p.id], group: g.id, ...(gained ? { spaceId: gained.id } : {}), score: 6 });
    }
  }
  // asta vinta
  const a = prev.auction;
  if (a && (!next.auction || next.auction.spaceId !== a.spaceId)) {
    const owner = next.ownership[a.spaceId]?.owner;
    if (owner !== undefined && prev.ownership[a.spaceId]?.owner !== owner) {
      const paid = Math.max(0, prev.players[owner].money - next.players[owner].money);
      out.push({ move, round, type: 'auctionWon', players: [owner], spaceId: a.spaceId, ...(paid ? { amount: paid } : {}), score: 3 + paid / 200 });
    }
  }
  // fallimenti
  for (const p of next.players) {
    if (!p.bankrupt || prev.players[p.id]?.bankrupt) continue;
    const creditor = prev.creditor;
    out.push({ move, round, type: 'bankrupt', players: creditor !== null && creditor !== undefined && creditor !== p.id ? [p.id, creditor] : [p.id], score: 8 });
  }
  // sorpasso in testa
  if (round >= OVERTAKE_FROM_ROUND) {
    const lb = leader(prevWorth, prev);
    const la = leader(nextWorth, next);
    if (lb !== null && la !== null && lb !== la) out.push({ move, round, type: 'overtake', players: [la, lb], score: 3 + Math.min(2, (nextWorth[la] - nextWorth[lb]) / 500) });
  }
  // vittoria
  if (next.phase === 'gameOver' && prev.phase !== 'gameOver' && next.winner !== null) out.push({ move, round, type: 'victory', players: [next.winner], score: 100 });
  void action;
  return out;
}

// Sceglie al massimo "max" momenti: niente doppioni (stesso tipo, stessi giocatori, stessa casella
// o quartiere: resta il più importante), la vittoria c'è sempre, a parità d'importanza vince il più
// vecchio. Il risultato è in ordine di mossa.
export function pickMoments(all: KeyMoment[], max = MAX_MOMENTS): KeyMoment[] {
  const limit = Math.max(0, Math.min(MAX_MOMENTS, max));
  const best = new Map<string, KeyMoment>();
  for (const m of all) {
    // i sorpassi tra le stesse due persone contano una volta; gli altri per casella o quartiere
    const key = m.type === 'overtake' ? `overtake:${[...m.players].sort().join(',')}` : `${m.type}:${m.players.join(',')}:${m.spaceId ?? m.group ?? ''}`;
    const old = best.get(key);
    if (!old || m.score > old.score) best.set(key, m);
  }
  return [...best.values()]
    .sort((x, y) => y.score - x.score || x.move - y.move || ORDER[x.type] - ORDER[y.type] || x.players.join().localeCompare(y.players.join()))
    .slice(0, limit)
    .sort((x, y) => x.move - y.move || ORDER[x.type] - ORDER[y.type]);
}

// Analisi a partire dagli stati già ricostruiti (per esempio replayStates di src/ui/replay.ts):
// states[0] è lo stato iniziale, states[i + 1] quello dopo actions[i].
export function analyzeStates(states: readonly GameState[], actions: readonly Action[], ctx: GameContext, opts: AnalysisOptions = {}): MatchAnalysis {
  const acc = new Analyzer(ctx, opts);
  if (states.length) acc.start(states[0]);
  for (let i = 1; i < states.length; i++) acc.push(states[i], actions[i - 1] ?? { type: 'endTurn' });
  return acc.finish(states.length - 1 === actions.length);
}

// Analisi dal salvataggio: rigioca il registro senza tenere tutti gli stati. Se un'azione non è
// più valida si ferma lì (complete = false) con quello che ha letto.
export function analyzeMatch(file: { initial: GameState; actions: readonly Action[] }, ctx: GameContext, opts: AnalysisOptions = {}): MatchAnalysis {
  // il generatore viene sempre dallo stato salvato: niente estrazioni nuove o diverse
  const replayCtx: GameContext = { board: ctx.board, cards: ctx.cards };
  const acc = new Analyzer(replayCtx, opts);
  let s = file.initial;
  acc.start(s);
  let complete = true;
  for (const a of file.actions) {
    try {
      s = applyAction(s, a, replayCtx);
    } catch {
      complete = false;
      break;
    }
    acc.push(s, a);
  }
  return acc.finish(complete);
}

class Analyzer {
  private prev: GameState | null = null;
  private prevWorth: number[] = [];
  private series: SeriesPoint[] = [];
  private all: KeyMoment[] = [];
  private moves = 0;
  private lastRound = 0;
  private readonly bigRent: number;

  constructor(
    private readonly ctx: GameContext,
    private readonly opts: AnalysisOptions,
  ) {
    this.bigRent = opts.bigRent ?? BIG_RENT_MOMENT;
  }

  start(s: GameState): void {
    const p = point(s, this.ctx, 0);
    this.series.push(p);
    this.prev = s;
    this.prevWorth = p.worth;
    this.lastRound = s.round ?? 1;
  }

  push(s: GameState, action: Action): void {
    if (!this.prev) return this.start(s);
    const index = this.moves + 1;
    const p = point(s, this.ctx, index);
    this.all.push(...momentsOf(this.prev, s, action, this.moves, this.ctx, this.prevWorth, p.worth, this.bigRent));
    if ((s.round ?? 1) !== this.lastRound) {
      this.series.push(p);
      this.lastRound = s.round ?? 1;
    }
    this.moves++;
    this.prev = s;
    this.prevWorth = p.worth;
  }

  finish(complete: boolean): MatchAnalysis {
    // l'ultimo stato entra sempre nel grafico
    const last = this.series[this.series.length - 1];
    if (this.prev && last && last.state !== this.moves) this.series.push({ round: this.prev.round ?? 1, state: this.moves, cash: this.prev.players.map((p) => (p.bankrupt ? 0 : p.money)), worth: this.prevWorth });
    return { players: this.prev?.players.length ?? 0, series: this.series, moments: pickMoments(this.all, this.opts.maxMoments), moves: this.moves, complete };
  }
}

// ---------- secondo ciclo: filtri e replay avanzato ----------

// Momenti decisivi di una persona e/o di alcuni tipi (i tre collegamenti Rivedi e Condividi di #98
// restano su pickMoments: questo filtro lavora sul risultato).
export function filterMoments(moments: readonly KeyMoment[], filter: { player?: number; types?: MomentType[] } = {}): KeyMoment[] {
  return moments.filter((m) => (filter.player === undefined || m.players.includes(filter.player)) && (!filter.types || filter.types.includes(m.type)));
}

export { ReplayIndex, CHECKPOINT_EVERY, type TurningFilter } from './replayIndex';
