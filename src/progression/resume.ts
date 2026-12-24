// Ripresa sicura della partita (ciclo 3, L8): dopo una pagina ricaricata, un'app chiusa o un
// telefono bloccato la partita riparte dal punto esatto (anche a metà asta, catena o scambio),
// per le partite sullo stesso schermo, con i telefoni, online, nella campagna e nell'allenamento.
//
// Regole:
//  - si salva dopo ogni mossa, ma al massimo una scrittura ogni 500 ms (ResumeWriter): le mosse
//    in mezzo si raccolgono e parte solo l'ultima;
//  - quando la pagina va in secondo piano o si chiude (pagehide, visibilitychange) si scrive
//    subito quello che aspetta (flush): l'ultima mossa non si perde;
//  - la chiave è protetta (safeStore): la copia precedente valida resta in "~prec", una
//    scrittura rotta o senza spazio non cancella quella buona;
//  - in lettura si controlla che lo stato salvato torni rigiocando il registro (se c'è): se non
//    torna si usa la copia precedente.
// Puro: archivio, orologio e timer arrivano da fuori. Nessun DOM tranne attachLifecycle, che
// riceve l'oggetto su cui ascoltare.
import type { Action, GameContext, GameState } from '../engine';
import { applyAction, chainChoices } from '../engine';
import type { LoadResult, SaveResult } from '../contracts/cycle2';
import { CYCLE3_DATA_VERSION, RESUME_KINDS, type ResumeKind, type ResumePoint, type ResumeRecord } from '../contracts/cycle3';
import { safeRead, safeRemove, safeWrite, type StorageLike } from './safeStore';

export { RESUME_KINDS };
export type { ResumeKind, ResumePoint, ResumeRecord };

export const RESUME_KEY = 'sdrogopoli-ripresa';
export const RESUME_GAP_MS = 500;

function looksLikeState(x: unknown): x is GameState {
  return !!x && typeof x === 'object' && Array.isArray((x as GameState).players) && typeof (x as GameState).phase === 'string' && !!(x as GameState).ownership;
}

// Forma del record letto dall'archivio (null = non riconosciuto).
export function parseResume(raw: unknown): ResumeRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ResumeRecord> & { version?: number };
  if (!RESUME_KINDS.includes(r.kind as ResumeKind)) return null;
  if (typeof r.board !== 'string' || !looksLikeState(r.state) || !looksLikeState(r.initial) || !Array.isArray(r.actions)) return null;
  const t = r.table;
  if (t !== undefined && (!t || typeof t.code !== 'string' || !Array.isArray(t.keys))) return null;
  return {
    v: typeof r.v === 'number' ? r.v : CYCLE3_DATA_VERSION,
    kind: r.kind as ResumeKind,
    board: r.board,
    initial: r.initial,
    actions: r.actions,
    state: r.state,
    savedAt: typeof r.savedAt === 'number' ? r.savedAt : 0,
    ...(t
      ? {
          table: {
            code: t.code,
            keys: t.keys.filter((k): k is [string, number] => Array.isArray(k) && typeof k[0] === 'string' && Number.isInteger(k[1])),
            ...(Array.isArray(t.phoneSeats) ? { phoneSeats: t.phoneSeats.filter((s) => Number.isInteger(s)) } : {}),
            ...(t.hostSeat === null || Number.isInteger(t.hostSeat) ? { hostSeat: t.hostSeat } : {}),
            ...(Number.isInteger(t.moves) ? { moves: t.moves } : {}),
            ...(Number.isInteger(t.epoch) && t.epoch! > 0 ? { epoch: t.epoch } : {}),
            ...(t.limitMs === null || (typeof t.limitMs === 'number' && t.limitMs > 0) ? { limitMs: t.limitMs } : {}),
          },
        }
      : {}),
    ...(r.boardData && typeof r.boardData === 'object' ? { boardData: r.boardData } : {}),
    ...(typeof r.stageId === 'string' ? { stageId: r.stageId } : {}),
    ...(typeof r.exerciseId === 'string' ? { exerciseId: r.exerciseId } : {}),
  };
}

// Testo da scrivere: il record con "version" in cima (per safeStore: dati futuri non si toccano).
export function serializeResume(rec: ResumeRecord): string {
  return JSON.stringify({ version: CYCLE3_DATA_VERSION, ...rec, v: CYCLE3_DATA_VERSION });
}

// Legge la partita da riprendere. data = null se non ce n'è. Con ctx si controlla anche che il
// registro rigiocato arrivi allo stato salvato (se no: copia precedente).
export function readResume(store: StorageLike | null | undefined, ctx?: GameContext): LoadResult<ResumeRecord> {
  return safeRead(store, RESUME_KEY, { maxVersion: CYCLE3_DATA_VERSION, parse: (raw) => {
    const rec = parseResume(raw);
    if (!rec || !ctx) return rec;
    return consistent(rec, ctx) ? rec : null;
  } });
}

// Il registro rigiocato dallo stato iniziale porta allo stato salvato? (online il registro è vuoto
// e lo stato iniziale è quello salvato all'ultimo cambio d'oste: niente da controllare.)
export function consistent(rec: ResumeRecord, ctx: GameContext): boolean {
  if (!rec.actions.length) return true;
  try {
    let s = rec.initial;
    for (const a of rec.actions) s = applyAction(s, a, ctx);
    return JSON.stringify(s) === JSON.stringify(rec.state);
  } catch {
    return false;
  }
}

// Partita finita o abbandonata: niente da riprendere (resta la copia precedente, come sempre).
export function clearResume(store: StorageLike | null | undefined): void {
  safeRemove(store, RESUME_KEY);
}

// Dove si è fermata la partita (per il messaggio "Riprendi: asta in corso…").
export function resumePoint(state: GameState, ctx?: GameContext): ResumePoint {
  if (state.phase === 'gameOver') return 'gameOver';
  if (state.trade) return 'trade';
  if (state.phase === 'auction') return 'auction';
  if (state.phase === 'buy') return 'buy';
  if (state.phase === 'cardChoice') return 'cardChoice';
  if (state.phase === 'mortgageChoice') return 'mortgageChoice';
  if ((state.players[state.current]?.money ?? 0) < 0) return 'debt';
  if (ctx && state.chains?.pending?.some((p) => p.player === state.current)) {
    try {
      if (chainChoices(state, ctx, state.current).some((c) => c.legal)) return 'chain';
    } catch {
      /* regole della città non ancora caricate */
    }
  }
  return state.phase === 'endTurn' ? 'endTurn' : 'roll';
}

export interface ResumeWriterOptions {
  now?: () => number;
  minGapMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  // chiamato dopo ogni scrittura (per mostrare "spazio finito" e simili)
  onWrite?: (result: SaveResult) => void;
}

// Salva dopo ogni mossa, al massimo una volta ogni minGapMs. push non scrive mai due volte nello
// stesso intervallo: tiene l'ultimo record e lo scrive allo scadere (o con flush).
export class ResumeWriter {
  private waiting: ResumeRecord | null = null;
  private lastAt = -Infinity;
  private timer: unknown = null;
  private now: () => number;
  private gap: number;
  private setTimer: (fn: () => void, ms: number) => unknown;
  private clearTimer: (id: unknown) => void;
  // scritture fatte e risultato dell'ultima
  writes = 0;
  last: SaveResult | null = null;

  constructor(
    private store: StorageLike | null | undefined,
    private opts: ResumeWriterOptions = {},
  ) {
    this.now = opts.now ?? (() => Date.now());
    this.gap = opts.minGapMs ?? RESUME_GAP_MS;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  }

  // C'è un record che aspetta di essere scritto?
  get pending(): boolean {
    return this.waiting !== null;
  }

  push(rec: ResumeRecord): void {
    this.waiting = rec;
    const wait = this.lastAt + this.gap - this.now();
    if (wait <= 0) {
      this.flush();
      return;
    }
    this.timer ??= this.setTimer(() => {
      this.timer = null;
      this.flush();
    }, wait);
  }

  // Scrive subito quello che aspetta (pagina che si chiude o va in secondo piano).
  flush(): SaveResult | null {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    const rec = this.waiting;
    if (!rec) return null;
    this.waiting = null;
    this.lastAt = this.now();
    this.last = safeWrite(this.store, RESUME_KEY, serializeResume(rec), { maxVersion: CYCLE3_DATA_VERSION });
    this.writes++;
    this.opts.onWrite?.(this.last);
    return this.last;
  }

  // Partita finita: si toglie quello che aspetta e la chiave.
  clear(): void {
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    this.waiting = null;
    clearResume(this.store);
  }
}

interface LifecycleTarget {
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

// Scrive subito quando la pagina si nasconde o si chiude. Restituisce la funzione per staccarsi.
export function attachLifecycle(writer: ResumeWriter, win: LifecycleTarget, doc?: { visibilityState: string } & LifecycleTarget): () => void {
  const now = () => void writer.flush();
  const vis = () => {
    if (doc?.visibilityState === 'hidden') writer.flush();
  };
  win.addEventListener('pagehide', now);
  win.addEventListener('beforeunload', now);
  doc?.addEventListener('visibilitychange', vis);
  return () => {
    win.removeEventListener('pagehide', now);
    win.removeEventListener('beforeunload', now);
    doc?.removeEventListener('visibilitychange', vis);
  };
}

// Il record di una partita sullo stesso schermo, nella campagna o nell'allenamento.
export function localRecord(kind: Exclude<ResumeKind, 'online' | 'phones'>, board: string, initial: GameState, actions: Action[], state: GameState, savedAt: number, extra: Pick<ResumeRecord, 'stageId' | 'exerciseId' | 'boardData'> = {}): ResumeRecord {
  return { v: CYCLE3_DATA_VERSION, kind, board, initial, actions, state, savedAt, ...extra };
}

// Quello che serve a HostRoom.restore (src/net/host.ts, HostSnapshot) per riprendere il tavolo.
export interface TableSnapshot {
  state: GameState;
  moves: number;
  keys: [string, number][];
  limitMs: number | null;
  hostSeat?: number;
  boardId?: string;
  phoneSeats?: number[];
  // cambio d'oste (net/failover.ts): senza, chi ha preso la guida e ricarica verrebbe ignorato
  epoch?: number;
}

// Record del tavolo (telefoni o online) dallo snapshot dell'oste. initial e registro: per i
// telefoni la partita locale (con annulla e replay), online lo stato di partenza conosciuto.
export function tableRecord(kind: 'online' | 'phones', code: string, snap: TableSnapshot, savedAt: number, log?: { initial: GameState; actions: Action[] }): ResumeRecord {
  return {
    v: CYCLE3_DATA_VERSION,
    kind,
    board: snap.boardId ?? '',
    initial: log?.initial ?? snap.state,
    actions: log?.actions ?? [],
    state: snap.state,
    savedAt,
    table: {
      code,
      keys: snap.keys,
      ...(snap.phoneSeats ? { phoneSeats: snap.phoneSeats } : {}),
      ...(snap.hostSeat !== undefined ? { hostSeat: snap.hostSeat } : {}),
      moves: snap.moves,
      ...(snap.epoch ? { epoch: snap.epoch } : {}),
      limitMs: snap.limitMs,
    },
  };
}

// Dallo stesso record allo snapshot per HostRoom.restore (null se il record non è di un tavolo).
export function tableSnapshot(rec: ResumeRecord): TableSnapshot | null {
  if (!rec.table) return null;
  return {
    state: rec.state,
    moves: rec.table.moves ?? 0,
    keys: rec.table.keys,
    limitMs: rec.table.limitMs ?? null,
    ...(typeof rec.table.hostSeat === 'number' ? { hostSeat: rec.table.hostSeat } : {}),
    ...(rec.board ? { boardId: rec.board } : {}),
    ...(rec.table.phoneSeats ? { phoneSeats: rec.table.phoneSeats } : {}),
    ...(rec.table.epoch ? { epoch: rec.table.epoch } : {}),
  };
}
