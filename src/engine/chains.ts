// Catene di conseguenze (regola facoltativa "chains", pensata per la campagna): una carta delle
// mappe (#96) o un evento di quartiere a tema (#97) propone a un giocatore due strade; quella
// scelta ha un effetto subito e una conseguenza qualche giro dopo.
//
// Regole di risoluzione (deterministiche, nessun numero casuale):
//  - offerta: alla carta pescata (a chi la pesca) o all'evento estratto (a chi ha più vie del
//    quartiere, a pari merito il posto più basso; nessuno = nessuna offerta). Una catena non si
//    offre due volte di fila alla stessa persona finché è in sospeso;
//  - scelta: nel proprio turno (fasi roll/endTurn, nessuno scambio aperto). Se il giocatore non
//    sceglie entro la fine del suo turno vale l'opzione di ripiego (fallback), che non costa mai
//    nulla subito;
//  - scadenza: all'inizio del giro dueRound, prima dei dividendi dei progetti e dell'evento di
//    quartiere, in ordine di dueRound e poi di scelta; decade se il giocatore è fallito o se la
//    condizione (una via del quartiere) non vale più;
//  - fallimento: le offerte in sospeso spariscono e le conseguenze decadono;
//  - fine partita: quello che non è ancora scaduto non si applica più;
//  - obiettivi segreti e obiettivi della partita si controllano dopo la risoluzione, come sempre.
import type { ChainChoiceView, ChainDef, ChainsState, PendingChain, ResolvedConsequence } from '../contracts/cycle2';
import type { GameContext, GameState } from './state';
import { cityOf } from './projects';

export type { ChainDef, ChainsState };

// Ultime conseguenze risolte conservate nello stato.
export const MAX_RESOLVED_CHAINS = 24;

const chain = (id: string, boardId: ChainDef['boardId'], trigger: ChainDef['trigger'], a: ChainDef['options'][0], b: ChainDef['options'][1]): ChainDef => ({ id, boardId, trigger, options: [a, b], fallback: 'b' });

export const CHAINS: readonly ChainDef[] = [
  // Lago (liquidità e rendite)
  chain('lago-foto-turisti', 'lago', { kind: 'card', cardId: 'lg-sorte-17' }, { id: 'a', now: -60, later: { delay: 3, amount: 140 } }, { id: 'b', now: 20, later: { delay: 2, amount: 0 } }),
  chain('lago-multa-barche', 'lago', { kind: 'card', cardId: 'lg-quartiere-19' }, { id: 'a', now: -40, later: { delay: 2, amount: 90, ifOwnsGroupStreet: 'darsena' } }, { id: 'b', now: 0, later: { delay: 2, amount: -30 } }),
  chain('lago-festa-pesce', 'lago', { kind: 'event', eventId: 'festa' }, { id: 'a', now: -80, later: { delay: 2, amount: 170, ifOwnsGroupStreet: 'pescatori' } }, { id: 'b', now: 0, later: { delay: 1, amount: 25 } }),
  chain('lago-banco-mercato', 'lago', { kind: 'event', eventId: 'mercatino' }, { id: 'a', now: -50, later: { delay: 3, amount: 120, ifOwnsGroupStreet: 'bancarelle' } }, { id: 'b', now: 15, later: { delay: 2, amount: 0 } }),
  // Alpi (pianificazione e riserve)
  chain('alpi-legna-inverno', 'alpi', { kind: 'card', cardId: 'al-sorte-18' }, { id: 'a', now: -70, later: { delay: 3, amount: 150 } }, { id: 'b', now: 0, later: { delay: 3, amount: -40 } }),
  chain('alpi-latte-malga', 'alpi', { kind: 'card', cardId: 'al-quartiere-18' }, { id: 'a', now: -50, later: { delay: 2, amount: 110, ifOwnsGroupStreet: 'malga' } }, { id: 'b', now: 20, later: { delay: 2, amount: 0 } }),
  chain('alpi-frana-sentiero', 'alpi', { kind: 'event', eventId: 'lavori' }, { id: 'a', now: -90, later: { delay: 2, amount: 160, ifOwnsGroupStreet: 'cunicoli' } }, { id: 'b', now: 0, later: { delay: 2, amount: -35 } }),
  chain('alpi-manutenzione-funivia', 'alpi', { kind: 'event', eventId: 'manutenzione' }, { id: 'a', now: -60, later: { delay: 3, amount: 130 } }, { id: 'b', now: 0, later: { delay: 1, amount: 20 } }),
  // Venti (aste e scambi)
  chain('venti-carico-sale', 'venti', { kind: 'card', cardId: 've-sorte-18' }, { id: 'a', now: -60, later: { delay: 2, amount: 130, ifOwnsGroupStreet: 'saline' } }, { id: 'b', now: 25, later: { delay: 2, amount: 0 } }),
  chain('venti-regata', 'venti', { kind: 'card', cardId: 've-quartiere-18' }, { id: 'a', now: -40, later: { delay: 3, amount: 100 } }, { id: 'b', now: 0, later: { delay: 2, amount: -25 } }),
  chain('venti-festa-vendemmia', 'venti', { kind: 'event', eventId: 'festa' }, { id: 'a', now: -80, later: { delay: 2, amount: 170, ifOwnsGroupStreet: 'vigne' } }, { id: 'b', now: 0, later: { delay: 1, amount: 25 } }),
  chain('venti-molo-lavori', 'venti', { kind: 'event', eventId: 'lavori' }, { id: 'a', now: -70, later: { delay: 3, amount: 150, ifOwnsGroupStreet: 'porticciolo' } }, { id: 'b', now: 0, later: { delay: 2, amount: -30 } }),
];

export function findChain(id: string): ChainDef | undefined {
  return CHAINS.find((c) => c.id === id);
}

export function chainsFor(boardId: string): ChainDef[] {
  return CHAINS.filter((c) => c.boardId === boardId);
}

export function emptyChains(): ChainsState {
  return { pending: [], scheduled: [], resolved: [] };
}

// Costo massimo di un'opzione: quello che si può arrivare a pagare, subito più dopo.
export function chainMaxCost(opt: ChainDef['options'][number]): number {
  return Math.max(0, -opt.now) + Math.max(0, -opt.later.amount);
}

function ownsStreetIn(state: GameState, ctx: GameContext, player: number, group: string): boolean {
  return ctx.board.spaces.some((s) => s.type === 'property' && s.group === group && state.ownership[s.id]?.owner === player);
}

// Si può scegliere adesso? (proprio turno, fasi roll/endTurn, nessuno scambio aperto)
function canChooseNow(state: GameState, player: number): boolean {
  return !!state.rules?.chains && state.current === player && !state.trade && (state.phase === 'roll' || state.phase === 'endTurn');
}

// Opzioni in sospeso di un giocatore, con legalità e costi (vuoto se non ne ha).
export function chainChoices(state: GameState, _ctx: GameContext, player: number): ChainChoiceView[] {
  const out: ChainChoiceView[] = [];
  const now = canChooseNow(state, player);
  for (const pend of state.chains?.pending ?? []) {
    if (pend.player !== player) continue;
    const def = findChain(pend.chainId);
    if (!def) continue;
    for (const opt of def.options) {
      const legal = now && (opt.now >= 0 || state.players[player].money >= -opt.now);
      out.push({ chainId: def.id, option: opt.id, now: opt.now, later: opt.later.amount, delay: opt.later.delay, legal, maxCost: chainMaxCost(opt), fallback: def.fallback === opt.id });
    }
  }
  return out;
}

// Applica una scelta (azione chooseChain). Restituisce un errore o null.
export function applyChainChoice(state: GameState, chainId: string, option: 'a' | 'b', fallback = false): 'err.notNow' | 'err.badChoice' | 'err.noMoney' | null {
  const c = state.chains;
  const idx = c?.pending.findIndex((p) => p.chainId === chainId && (fallback || p.player === state.current)) ?? -1;
  if (!c || idx < 0) return 'err.notNow';
  const pend = c.pending[idx];
  if (!fallback && !canChooseNow(state, pend.player)) return 'err.notNow';
  const def = findChain(chainId);
  const opt = def?.options.find((o) => o.id === option);
  if (!def || !opt) return 'err.badChoice';
  const me = state.players[pend.player];
  if (opt.now < 0 && me.money < -opt.now && !fallback) return 'err.noMoney';
  me.money += opt.now;
  c.pending.splice(idx, 1);
  c.scheduled.push({ chainId, option, player: pend.player, dueRound: state.round + opt.later.delay, amount: opt.later.amount, ...(opt.later.ifOwnsGroupStreet ? { ifOwnsGroupStreet: opt.later.ifOwnsGroupStreet } : {}) });
  return null;
}

function pushResolved(c: ChainsState, r: ResolvedConsequence): void {
  c.resolved.push(r);
  c.total = (c.total ?? 0) + 1;
  if (c.resolved.length > MAX_RESOLVED_CHAINS) c.resolved.splice(0, c.resolved.length - MAX_RESOLVED_CHAINS);
}

// Inizio giro: risolve le conseguenze scadute (ordine: dueRound, poi ordine di scelta).
export function resolveDueChains(state: GameState, ctx: GameContext): ResolvedConsequence[] {
  const c = state.chains;
  if (!c || !state.rules?.chains) return [];
  const due = c.scheduled.map((s, i) => ({ s, i })).filter(({ s }) => s.dueRound <= state.round);
  due.sort((x, y) => x.s.dueRound - y.s.dueRound || x.i - y.i);
  const done: ResolvedConsequence[] = [];
  for (const { s } of due) {
    const p = state.players[s.player];
    const ok = p && !p.bankrupt && (!s.ifOwnsGroupStreet || ownsStreetIn(state, ctx, s.player, s.ifOwnsGroupStreet));
    if (ok) p.money += s.amount;
    const r: ResolvedConsequence = { chainId: s.chainId, option: s.option, player: s.player, round: state.round, amount: ok ? s.amount : 0, outcome: ok ? 'paid' : 'void' };
    pushResolved(c, r);
    done.push(r);
  }
  c.scheduled = c.scheduled.filter((s) => s.dueRound > state.round);
  return done;
}

function offer(state: GameState, chainId: string, player: number): void {
  const c = (state.chains ??= emptyChains());
  if (state.players[player]?.bankrupt) return;
  if (c.pending.some((p) => p.chainId === chainId && p.player === player)) return;
  const pend: PendingChain = { chainId, player, offeredRound: state.round, armed: state.current === player };
  c.pending.push(pend);
}

// Offerte nate da questa mossa: carte pescate (righe nuove del registro) ed evento nuovo.
export function offerChains(prev: GameState, next: GameState, ctx: GameContext): void {
  const city = cityOf(ctx);
  if (!city || !next.rules?.chains) return;
  const defs = chainsFor(city);
  const fresh = next.log.slice(prev.log.length);
  for (const line of fresh) {
    if (typeof line !== 'object' || line.k !== 'log.draws') continue;
    const card = String(line.p?.card ?? '');
    for (const d of defs) if (d.trigger.kind === 'card' && d.trigger.cardId === card) offer(next, d.id, next.current);
  }
  const ev = next.event;
  if (ev && (ev.round !== prev.event?.round || ev.id !== prev.event?.id || ev.group !== prev.event?.group)) {
    for (const d of defs) {
      if (d.trigger.kind !== 'event' || d.trigger.eventId !== ev.id) continue;
      const streets = ctx.board.spaces.filter((s) => s.type === 'property' && s.group === ev.group);
      let best: number | null = null;
      let bestCount = 0;
      for (const p of next.players) {
        if (p.bankrupt) continue;
        const n = streets.filter((s) => next.ownership[s.id]?.owner === p.id).length;
        if (n > bestCount) {
          best = p.id;
          bestCount = n;
        }
      }
      if (best !== null) offer(next, d.id, best);
    }
  }
}

// Fine del turno di "player": le offerte già armate prendono l'opzione di ripiego. Le offerte
// arrivate fuori turno si armano quando tocca a quel giocatore.
export function expireChains(next: GameState, endedBy: number | null): void {
  const c = next.chains;
  if (!c) return;
  if (endedBy !== null) {
    for (const pend of c.pending.filter((p) => p.player === endedBy && p.armed)) {
      const def = findChain(pend.chainId);
      if (def) applyChainChoice(next, pend.chainId, def.fallback, true);
    }
  }
  for (const pend of c.pending) if (pend.player === next.current) pend.armed = true;
}

// Fallimento: via le offerte, decadono le conseguenze.
export function dropBankruptChains(next: GameState): void {
  const c = next.chains;
  if (!c) return;
  const gone = new Set(next.players.filter((p) => p.bankrupt).map((p) => p.id));
  if (!gone.size) return;
  c.pending = c.pending.filter((p) => !gone.has(p.player));
  for (const s of c.scheduled.filter((x) => gone.has(x.player))) pushResolved(c, { chainId: s.chainId, option: s.option, player: s.player, round: next.round, amount: 0, outcome: 'void' });
  c.scheduled = c.scheduled.filter((s) => !gone.has(s.player));
}
