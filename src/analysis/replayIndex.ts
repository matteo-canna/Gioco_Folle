// Replay avanzato (C11): punti di ripristino distanziati, ricerca diretta di uno stato, capitoli,
// momenti di svolta filtrabili per persona e tipo, confronto fra due mosse.
// Non conserva ogni stato: tiene una copia ogni "every" mosse più pochi numeri per mossa (giro,
// contanti e patrimonio), quindi anche le partite lunghe restano leggere. Gli stati intermedi si
// ricostruiscono rigiocando dal punto di ripristino più vicino (stesso risultato della riproduzione
// integrale: lo verifica tests/replay-avanzato.test.ts su 100 registri).
import { applyAction, netWorth, ownsWholeGroup, type Action, type GameContext, type GameState } from '../engine';
import type { MoveComparison, ReplayChapter, TurningPoint } from '../contracts/cycle2';

export const CHECKPOINT_EVERY = 30;
// Variazione di patrimonio in una mossa da cui la mossa conta come "svolta".
export const SWING = 300;
export const BIG_RENT_POINT = 200;

interface Row {
  round: number;
  current: number;
  phase: string;
  cash: number[];
  worth: number[];
  // completamenti di quartiere e fallimenti dopo la mossa (per le svolte)
  groups: string[];
  bankrupt: number[];
}

export interface TurningFilter {
  player?: number;
  types?: TurningPoint['reason']['code'][];
}

// Lavoro già fatto per un indice (il motore in background lo prepara e lo spedisce alla pagina).
export interface Prepared {
  checkpoints: Map<number, GameState>;
  rows: Row[];
  read: number;
  complete: boolean;
}

function rowOf(ctx: GameContext, s: GameState, prev: GameState | null): Row {
  const groups: string[] = [];
  if (prev) for (const g of ctx.board.groups) for (const p of s.players) if (!p.bankrupt && ownsWholeGroup(s, ctx, p.id, g.id) && !ownsWholeGroup(prev, ctx, p.id, g.id)) groups.push(`${p.id}:${g.id}`);
  return {
    round: s.round ?? 1,
    current: s.current,
    phase: s.phase,
    cash: s.players.map((p) => (p.bankrupt ? 0 : p.money)),
    worth: s.players.map((p) => (p.bankrupt ? 0 : netWorth(s, ctx, p.id))),
    groups,
    bankrupt: prev ? s.players.filter((p) => p.bankrupt && !prev.players[p.id]?.bankrupt).map((p) => p.id) : [],
  };
}

// Rigioca il registro una mossa alla volta (un passo per mossa) e alla fine restituisce il lavoro.
function* walkReplay(file: { initial: GameState; actions: readonly Action[] }, ctx: GameContext, every: number): Generator<void, Prepared, void> {
  let s = file.initial;
  const out: Prepared = { checkpoints: new Map([[0, s]]), rows: [rowOf(ctx, s, null)], read: 0, complete: true };
  for (const a of file.actions) {
    let next: GameState;
    try {
      next = applyAction(s, a, ctx);
    } catch {
      out.complete = false;
      break;
    }
    out.read++;
    out.rows.push(rowOf(ctx, next, s));
    if (out.read % every === 0) out.checkpoints.set(out.read, next);
    s = next;
    yield;
  }
  return out;
}

function drain(it: Generator<void, Prepared, void>): Prepared {
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

// Prepara l'indice senza costruirlo (per il motore in background, ciclo 3): stesso lavoro del costruttore.
export function prepareReplay(file: { initial: GameState; actions: readonly Action[] }, ctx: GameContext, every = CHECKPOINT_EVERY): Prepared {
  return drain(walkReplay(file, { board: ctx.board, cards: ctx.cards }, Math.max(1, Math.floor(every))));
}

export class ReplayIndex {
  private readonly checkpoints = new Map<number, GameState>();
  private readonly rows: Row[] = [];
  private readonly ctx: GameContext;
  readonly actions: readonly Action[];
  // mosse lette (false se il registro si interrompe prima della fine)
  readonly complete: boolean;
  readonly every: number;

  constructor(file: { initial: GameState; actions: readonly Action[] }, ctx: GameContext, every = CHECKPOINT_EVERY, prepared?: Prepared) {
    this.ctx = { board: ctx.board, cards: ctx.cards };
    this.every = Math.max(1, Math.floor(every));
    const walk = prepared ?? drain(walkReplay(file, this.ctx, this.every));
    walk.checkpoints.forEach((v, k) => this.checkpoints.set(k, v));
    this.rows.push(...walk.rows);
    this.actions = file.actions.slice(0, walk.read);
    this.complete = walk.complete;
  }

  // Come il costruttore, ma a pezzi: ogni "sliceMs" millisecondi lascia respirare la pagina (su un
  // telefono lento l'indice di una partita lunga può chiedere quasi un secondo). Stesso risultato.
  static async build(file: { initial: GameState; actions: readonly Action[] }, ctx: GameContext, every = CHECKPOINT_EVERY, sliceMs = 8): Promise<ReplayIndex> {
    const plain = { board: ctx.board, cards: ctx.cards };
    const it = walkReplay(file, plain, Math.max(1, Math.floor(every)));
    let start = performance.now();
    for (;;) {
      const r = it.next();
      if (r.done) return new ReplayIndex(file, plain, every, r.value);
      if (performance.now() - start >= sliceMs) {
        await new Promise((ok) => setTimeout(ok, 0));
        start = performance.now();
      }
    }
  }

  // Numero di stati (stato iniziale compreso).
  get length(): number {
    return this.rows.length;
  }

  // Stati effettivamente conservati in memoria.
  get stored(): number {
    return this.checkpoints.size;
  }

  // Stato numero i (0 = iniziale, i = dopo la mossa i-1). null fuori dai limiti.
  stateAt(i: number): GameState | null {
    if (!Number.isInteger(i) || i < 0 || i >= this.rows.length) return null;
    const base = Math.floor(i / this.every) * this.every;
    let s = this.checkpoints.get(base)!;
    for (let k = base; k < i; k++) s = applyAction(s, this.actions[k], this.ctx);
    return s;
  }

  // Numeri dello stato i senza ricostruirlo.
  info(i: number): Readonly<Row> | null {
    return this.rows[i] ?? null;
  }

  // Tre capitoli: apertura (finché almeno metà delle caselle in vendita non ha un padrone, al più
  // fino al giro 8), sviluppo, finale (dal primo fallimento, o dagli ultimi due giri di una partita
  // a tempo, o dall'ultimo quinto delle mosse).
  chapters(): ReplayChapter[] {
    const n = this.rows.length - 1;
    if (n <= 0) return [{ id: 'apertura', fromState: 0, toState: 0, fromRound: this.rows[0]?.round ?? 1, toRound: this.rows[0]?.round ?? 1 }];
    const buyable = this.ctx.board.spaces.filter((s) => 'price' in s).length || 1;
    let openEnd = n;
    // l'apertura si misura sugli stati conservati più vicini: conta i padroni ai punti di ripristino
    for (const [idx, st] of [...this.checkpoints.entries()].sort((a, b) => a[0] - b[0])) {
      if (Object.keys(st.ownership).length * 2 >= buyable || (st.round ?? 1) > 8) {
        openEnd = idx;
        break;
      }
    }
    const firstBankrupt = this.rows.findIndex((r) => r.bankrupt.length > 0);
    const max = this.stateAt(0)!.rules?.maxRounds;
    const timed = max ? this.rows.findIndex((r) => r.round >= max - 1) : -1;
    const candidates = [firstBankrupt, timed, Math.floor(n * 0.8)].filter((x) => x > 0);
    let finalStart = Math.min(...candidates);
    openEnd = Math.min(openEnd, n);
    finalStart = Math.max(finalStart, openEnd);
    const out: ReplayChapter[] = [{ id: 'apertura', fromState: 0, toState: openEnd, fromRound: this.rows[0].round, toRound: this.rows[openEnd].round }];
    if (finalStart > openEnd) out.push({ id: 'sviluppo', fromState: openEnd, toState: finalStart, fromRound: this.rows[openEnd].round, toRound: this.rows[finalStart].round });
    out.push({ id: 'finale', fromState: finalStart, toState: n, fromRound: this.rows[finalStart].round, toRound: this.rows[n].round });
    return out;
  }

  // Momenti di svolta con ragione verificabile, filtrabili per persona e tipo, in ordine di mossa.
  turningPoints(filter: TurningFilter = {}): TurningPoint[] {
    const out: TurningPoint[] = [];
    for (let i = 1; i < this.rows.length; i++) {
      const a = this.rows[i - 1];
      const b = this.rows[i];
      const action = this.actions[i - 1];
      const cashDelta = b.cash.map((c, k) => c - (a.cash[k] ?? 0));
      const worthDelta = b.worth.map((w, k) => w - (a.worth[k] ?? 0));
      const base = { state: i, move: i - 1, round: b.round, cashDelta, worthDelta };
      const leader = (r: Row) => r.worth.reduce((best, w, k) => (w > r.worth[best] ? k : best), 0);
      if (b.round >= 3 && leader(a) !== leader(b)) out.push({ ...base, players: [leader(b), leader(a)], reason: { code: 'leadChange', amount: b.worth[leader(b)] - b.worth[leader(a)] } });
      for (const gk of b.groups) {
        const [p, group] = gk.split(':');
        out.push({ ...base, players: [Number(p)], reason: { code: 'groupCompleted', group } });
      }
      for (const p of b.bankrupt) out.push({ ...base, players: [p], reason: { code: 'bankrupt' } });
      if (action?.type === 'acceptTrade') {
        const st = this.stateAt(i - 1);
        if (st?.trade) out.push({ ...base, players: [st.trade.from, st.trade.to], reason: { code: 'trade' } });
      }
      // grande affitto: il giocatore di turno perde contanti e un altro li guadagna con un lancio
      if (action?.type === 'roll') {
        const payer = a.current;
        const paid = -cashDelta[payer];
        const receiver = cashDelta.findIndex((d, k) => k !== payer && d >= BIG_RENT_POINT && d === paid);
        if (paid >= BIG_RENT_POINT && receiver >= 0) out.push({ ...base, players: [payer, receiver], reason: { code: 'bigRent', amount: paid } });
      }
      if (a.phase === 'auction' && b.phase !== 'auction') {
        const winner = cashDelta.findIndex((d) => d < 0);
        if (winner >= 0) out.push({ ...base, players: [winner], reason: { code: 'auctionWon', amount: -cashDelta[winner] } });
      }
      const swinger = worthDelta.reduce((best, d, k) => (Math.abs(d) > Math.abs(worthDelta[best]) ? k : best), 0);
      if (Math.abs(worthDelta[swinger]) >= SWING && !out.some((t) => t.state === i)) out.push({ ...base, players: [swinger], reason: { code: 'swing', amount: worthDelta[swinger] } });
    }
    return out.filter((t) => (filter.player === undefined || t.players.includes(filter.player)) && (!filter.types || filter.types.includes(t.reason.code)));
  }

  // Confronto fra la mossa giocata e un'alternativa dallo stesso stato (stessi dadi: il generatore
  // riparte dallo stesso punto). Patrimonio di tutti dopo l'una e dopo l'altra.
  compareMove(move: number, alternative: Action): MoveComparison | null {
    const before = this.stateAt(move);
    const played = this.rows[move + 1];
    if (!before || !played) return null;
    try {
      const alt = applyAction(before, alternative, this.ctx);
      return { move, played: [...played.worth], alternative: alt.players.map((p) => (p.bankrupt ? 0 : netWorth(alt, this.ctx, p.id))), legal: true };
    } catch {
      return { move, played: [...played.worth], alternative: [...played.worth], legal: false };
    }
  }
}
