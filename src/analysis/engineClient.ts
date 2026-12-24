// Motore in background (ciclo 3, L4): un'interfaccia asincrona unica per i calcoli pesanti (mossa e
// piani del computer, previsione dei soldi, confronto dell'allenamento, alternative di scambio, indice
// del replay). Prova a usare un Web Worker; se non parte (browser vecchi, app per Mac senza Worker,
// test) calcola direttamente nella pagina, con lo stesso risultato.
// Una richiesta con la stessa "key" di una ancora in corso la sostituisce: la vecchia finisce con
// EngineError("superseded"). Si carica con import() quando serve.
import { needsCityCode, type Action, type GameContext, type GameState } from '../engine';
import type { EngineErrorCode, EngineMode } from '../contracts/cycle3';
import type { BotPlan, ChoiceComparison, Forecast, TradeAlternative } from '../contracts/cycle2';
import type { ForecastOptions } from './forecast';
import type { CompareOptions } from './training';
import type { TradeOptionsInput } from './tradeOptions';
import { ReplayIndex, CHECKPOINT_EVERY } from './replayIndex';
import { runTask, type EngineTask, type FromEngine, type PlainPrepared, type ToEngine } from './engineTasks';

export class EngineError extends Error {
  constructor(readonly code: EngineErrorCode, message: string = code) {
    super(message);
    this.name = 'EngineError';
  }
}

export interface RequestOptions {
  // richieste con la stessa chiave: vale solo l'ultima (es. 'forecast', 'bot')
  key?: string;
  signal?: AbortSignal;
}

// Il minimo di un Worker che serve qui (così i test possono passarne uno finto).
export interface WorkerLike {
  postMessage(msg: ToEngine): void;
  onmessage: ((e: { data: FromEngine }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  terminate(): void;
}

export interface EngineClientOptions {
  // false = sempre calcolo diretto; una funzione = come creare il Worker (test)
  worker?: boolean | (() => WorkerLike);
  // quanto aspettare il primo segnale del Worker prima di arrendersi (ms)
  startTimeoutMs?: number;
}

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  key?: string;
  run: () => unknown;
  cleanup: () => void;
}

function defaultWorker(): WorkerLike | null {
  try {
    if (typeof Worker === 'undefined') return null;
    return new Worker(new URL('./engineWorker.ts', import.meta.url), { type: 'module', name: 'motore' }) as unknown as WorkerLike;
  } catch {
    return null;
  }
}

export class EngineClient {
  private worker: WorkerLike | null = null;
  private modeNow: EngineMode = 'direct';
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private byKey = new Map<string, number>();
  private ctxIds = new WeakMap<object, number>();
  private ctxCount = 0;
  private disposed = false;
  // si risolve con il modo scelto: 'worker' appena il Worker risponde, altrimenti 'direct'
  readonly ready: Promise<EngineMode>;

  constructor(opts: EngineClientOptions = {}) {
    const make = typeof opts.worker === 'function' ? opts.worker : opts.worker === false ? null : defaultWorker;
    let w: WorkerLike | null = null;
    try {
      w = make ? make() : null;
    } catch {
      w = null;
    }
    if (!w) {
      this.ready = Promise.resolve('direct');
      return;
    }
    this.worker = w;
    this.ready = new Promise<EngineMode>((ok) => {
      const timer = setTimeout(() => {
        this.fallBack();
        ok('direct');
      }, opts.startTimeoutMs ?? 4000);
      w.onmessage = (e) => {
        const msg = e.data;
        if (msg.t === 'ready') {
          clearTimeout(timer);
          if (this.worker) this.modeNow = 'worker';
          ok(this.modeNow);
          return;
        }
        this.receive(msg);
      };
      w.onerror = () => {
        clearTimeout(timer);
        this.fallBack();
        ok('direct');
      };
      w.postMessage({ t: 'ping' });
    });
  }

  get mode(): EngineMode {
    return this.modeNow;
  }

  // Il Worker non c'è più: tutto quello che aspettava si calcola qui.
  private fallBack(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        /* già chiuso */
      }
    }
    this.worker = null;
    this.modeNow = 'direct';
    for (const [id, p] of [...this.pending]) this.settleDirect(id, p);
  }

  private receive(msg: FromEngine): void {
    if (msg.t === 'ready') return;
    const p = this.pending.get(msg.id);
    if (!p) return;
    this.finish(msg.id, p);
    if (msg.t === 'done') p.resolve(msg.result);
    else p.reject(new EngineError('failed', msg.message));
  }

  private finish(id: number, p: Pending): void {
    this.pending.delete(id);
    if (p.key && this.byKey.get(p.key) === id) this.byKey.delete(p.key);
    p.cleanup();
  }

  private settleDirect(id: number, p: Pending): void {
    // un giro del ciclo degli eventi, così la richiesta resta asincrona e annullabile
    setTimeout(() => {
      if (!this.pending.has(id)) return;
      this.finish(id, p);
      try {
        p.resolve(p.run());
      } catch (e) {
        p.reject(new EngineError('failed', e instanceof Error ? e.message : String(e)));
      }
    }, 0);
  }

  private ctxId(ctx: GameContext): number {
    let id = this.ctxIds.get(ctx.board);
    if (id === undefined) {
      id = ++this.ctxCount;
      this.ctxIds.set(ctx.board, id);
      this.worker?.postMessage({ t: 'ctx', id, ctx: { board: ctx.board, cards: ctx.cards } });
    }
    return id;
  }

  private request<T>(task: EngineTask, args: unknown[], ctx: GameContext, state: GameState, opts: RequestOptions = {}): Promise<T> {
    if (this.disposed) return Promise.reject(new EngineError('disposed'));
    if (opts.signal?.aborted) return Promise.reject(new EngineError('aborted'));
    const id = this.nextId++;
    const run = () => runTask(task, args as never, ctx);
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => this.cancel(id, 'aborted');
      opts.signal?.addEventListener('abort', onAbort, { once: true });
      const p: Pending = { resolve: resolve as (v: unknown) => void, reject, key: opts.key, run, cleanup: () => opts.signal?.removeEventListener('abort', onAbort) };
      if (opts.key) {
        const old = this.byKey.get(opts.key);
        if (old !== undefined) this.cancel(old, 'superseded');
        this.byKey.set(opts.key, id);
      }
      this.pending.set(id, p);
      // un contesto con un generatore proprio (prove) non si può spedire: si calcola qui
      if (this.worker && this.modeNow === 'worker' && !ctx.rng) {
        this.worker.postMessage({ t: 'run', id, ctx: this.ctxId(ctx), task, args, cityRules: needsCityCode(state.rules) });
      } else if (this.worker && !ctx.rng) {
        // il Worker sta ancora partendo: si aspetta di sapere se c'è
        void this.ready.then(() => {
          if (!this.pending.has(id)) return;
          if (this.worker && this.modeNow === 'worker') this.worker.postMessage({ t: 'run', id, ctx: this.ctxId(ctx), task, args, cityRules: needsCityCode(state.rules) });
          else this.settleDirect(id, p);
        });
      } else this.settleDirect(id, p);
    });
  }

  // Annulla una richiesta in corso (la promessa finisce con EngineError).
  private cancel(id: number, code: EngineErrorCode): void {
    const p = this.pending.get(id);
    if (!p) return;
    this.finish(id, p);
    this.worker?.postMessage({ t: 'cancel', id });
    p.reject(new EngineError(code));
  }

  botAction(state: GameState, ctx: GameContext, opts?: RequestOptions): Promise<Action> {
    return this.request('botAction', [state], ctx, state, opts);
  }
  botPlans(state: GameState, ctx: GameContext, seat: number, budget?: number, opts?: RequestOptions): Promise<BotPlan[]> {
    return this.request('botPlans', [state, seat, budget], ctx, state, opts);
  }
  forecast(state: GameState, ctx: GameContext, player: number, fopts: ForecastOptions = {}, opts?: RequestOptions): Promise<Forecast> {
    return this.request('forecast', [state, player, fopts], ctx, state, opts);
  }
  compareChoices(state: GameState, ctx: GameContext, choices: readonly Action[], copts: CompareOptions = {}, opts?: RequestOptions): Promise<ChoiceComparison> {
    return this.request('compareChoices', [state, choices, copts], ctx, state, opts);
  }
  tradeAlternatives(state: GameState, ctx: GameContext, from: number, topts: TradeOptionsInput = {}, opts?: RequestOptions): Promise<TradeAlternative[]> {
    return this.request('tradeAlternatives', [state, from, topts], ctx, state, opts);
  }
  async replayIndex(file: { initial: GameState; actions: readonly Action[] }, ctx: GameContext, every = CHECKPOINT_EVERY, opts?: RequestOptions): Promise<ReplayIndex> {
    // senza Worker: a pezzi da 8 ms, così la pagina non si blocca (stesso risultato)
    if ((await this.ready) === 'direct' || ctx.rng) {
      if (this.disposed) throw new EngineError('disposed');
      if (opts?.signal?.aborted) throw new EngineError('aborted');
      return ReplayIndex.build(file, ctx, every);
    }
    const p = await this.request<PlainPrepared>('replayIndex', [file, every], ctx, file.initial, opts);
    return new ReplayIndex(file, ctx, every, { ...p, checkpoints: new Map(p.checkpoints) });
  }

  // Chiude il Worker; le richieste in corso finiscono con EngineError("disposed").
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const [id] of [...this.pending]) this.cancel(id, 'disposed');
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        /* già chiuso */
      }
    }
    this.worker = null;
    this.modeNow = 'direct';
  }
}

export function createEngineClient(opts: EngineClientOptions = {}): EngineClient {
  return new EngineClient(opts);
}
