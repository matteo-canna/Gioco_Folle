// Motore in background (ciclo 3, L4): stesso risultato con e senza Worker, richieste superate
// annullate, ripiego sul calcolo diretto quando il Worker non parte o si rompe.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, type Action, type GameContext, type GameState } from '../src/engine';
import { createEngineClient, EngineError, type WorkerLike } from '../src/analysis/engineClient';
import type { FromEngine, ToEngine } from '../src/analysis/engineTasks';
import { forecast } from '../src/analysis/forecast';
import { compareChoices } from '../src/analysis/training';
import { tradeAlternatives } from '../src/analysis/tradeOptions';
import { ReplayIndex } from '../src/analysis/replayIndex';

// Il vero engineWorker.ts, eseguito qui con un "self" finto: i messaggi passano per structuredClone
// come tra pagina e Worker.
type Scope = { postMessage(m: FromEngine): void; onmessage: ((e: { data: ToEngine }) => void) | null };
const scope: Scope = { postMessage: () => {}, onmessage: null };
let current: FakeWorker | null = null;

class FakeWorker implements WorkerLike {
  onmessage: ((e: { data: FromEngine }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  terminated = false;
  sent: ToEngine[] = [];
  constructor() {
    current = this;
    scope.postMessage = (m) => setTimeout(() => !this.terminated && this.onmessage?.({ data: structuredClone(m) }), 0);
  }
  postMessage(msg: ToEngine): void {
    this.sent.push(msg);
    setTimeout(() => !this.terminated && scope.onmessage?.({ data: structuredClone(msg) }), 0);
  }
  terminate(): void {
    this.terminated = true;
  }
}

beforeAll(async () => {
  (globalThis as unknown as { self: Scope }).self = scope;
  await import('../src/analysis/engineWorker');
});
afterAll(() => {
  delete (globalThis as unknown as { self?: Scope }).self;
});

function game(seed: number, rules = {}): { ctx: GameContext; states: GameState[]; actions: Action[] } {
  const ctx: GameContext = { board: boardChoice(['lago', 'alpi', 'venti'][seed % 3]).data, cards };
  let s = createGame(['A', 'B', 'C'].map((name) => ({ name, isBot: true, bot: { level: 'difficile' as const, style: 'equilibrato' as const } })), ctx, { maxRounds: 12, ...rules }, seed);
  const states = [s];
  const actions: Action[] = [];
  while (s.phase !== 'gameOver' && actions.length < 1500) {
    const a = chooseBotAction(s, ctx);
    s = applyAction(s, a, ctx);
    actions.push(a);
    states.push(s);
  }
  return { ctx, states, actions };
}

describe('motore in background: stesso risultato del calcolo diretto', () => {
  it('mosse e piani del computer, previsione, allenamento, scambi e replay', async () => {
    const engine = createEngineClient({ worker: () => new FakeWorker() });
    expect(await engine.ready).toBe('worker');
    for (const [seed, rules] of [[3, {}], [4, { projects: true, chains: true }], [5, { secretAuctions: true, shares: true }]] as const) {
      const { ctx, states, actions } = game(seed, rules);
      for (const s of states.filter((_, i) => i % 7 === 0)) {
        if (s.phase === 'gameOver') continue;
        expect(await engine.botAction(s, ctx)).toEqual(chooseBotAction(s, ctx));
      }
      const mid = states[Math.floor(states.length / 2)];
      expect(await engine.forecast(mid, ctx, 1, { samples: 60 })).toEqual(forecast(mid, ctx, 1, { samples: 60 }));
      expect(await engine.tradeAlternatives(mid, ctx, mid.current)).toEqual(tradeAlternatives(mid, ctx, mid.current));
      const roll = states.find((s) => s.phase === 'buy');
      if (roll) {
        const choices: Action[] = [{ type: 'buy' }, { type: 'decline' }];
        expect(await engine.compareChoices(roll, ctx, choices, { samples: 6, horizonRounds: 2 })).toEqual(compareChoices(roll, ctx, choices, { samples: 6, horizonRounds: 2 }));
      }
      const viaWorker = await engine.replayIndex({ initial: states[0], actions }, ctx, 20);
      const direct = new ReplayIndex({ initial: states[0], actions }, ctx, 20);
      expect(viaWorker.length).toBe(direct.length);
      expect(viaWorker.chapters()).toEqual(direct.chapters());
      for (const i of [0, 17, Math.floor(actions.length / 2), actions.length]) expect(viaWorker.stateAt(i)).toEqual(direct.stateAt(i));
    }
    expect(engine.mode).toBe('worker');
    engine.dispose();
  }, 60_000);

  it('il calcolo diretto (senza Worker) dà gli stessi risultati', async () => {
    const engine = createEngineClient({ worker: false });
    expect(await engine.ready).toBe('direct');
    const { ctx, states } = game(7);
    const s = states[40];
    expect(await engine.botAction(s, ctx)).toEqual(chooseBotAction(s, ctx));
    expect(await engine.forecast(s, ctx, 0, { samples: 40 })).toEqual(forecast(s, ctx, 0, { samples: 40 }));
  });
});

describe('motore in background: annullamento e ripiego', () => {
  it('una richiesta con la stessa chiave sostituisce la precedente', async () => {
    const engine = createEngineClient({ worker: () => new FakeWorker() });
    await engine.ready;
    const { ctx, states } = game(8);
    const first = engine.forecast(states[10], ctx, 0, { samples: 40 }, { key: 'previsione' });
    const second = engine.forecast(states[20], ctx, 0, { samples: 40 }, { key: 'previsione' });
    await expect(first).rejects.toMatchObject({ code: 'superseded' });
    expect(await second).toEqual(forecast(states[20], ctx, 0, { samples: 40 }));
    // il Worker ha ricevuto l'annullamento
    expect(current!.sent.some((m) => m.t === 'cancel')).toBe(true);
    engine.dispose();
  });

  it('il segnale di annullamento ferma la richiesta; dopo dispose niente più calcoli', async () => {
    const engine = createEngineClient({ worker: false });
    const { ctx, states } = game(9);
    const ctrl = new AbortController();
    const p = engine.botAction(states[5], ctx, { signal: ctrl.signal });
    ctrl.abort();
    await expect(p).rejects.toBeInstanceOf(EngineError);
    await expect(p).rejects.toMatchObject({ code: 'aborted' });
    const q = engine.botAction(states[6], ctx);
    engine.dispose();
    await expect(q).rejects.toMatchObject({ code: 'disposed' });
    await expect(engine.botAction(states[6], ctx)).rejects.toMatchObject({ code: 'disposed' });
  });

  it('il Worker non parte o non risponde: si calcola direttamente', async () => {
    const { ctx, states } = game(10);
    const broken = createEngineClient({
      worker: () => {
        throw new Error('niente Worker');
      },
    });
    expect(await broken.ready).toBe('direct');
    expect(await broken.botAction(states[3], ctx)).toEqual(chooseBotAction(states[3], ctx));
    const silent: WorkerLike = { postMessage() {}, onmessage: null, onerror: null, terminate() {} };
    const mute = createEngineClient({ worker: () => silent, startTimeoutMs: 20 });
    const pending = mute.botAction(states[4], ctx);
    expect(await mute.ready).toBe('direct');
    expect(await pending).toEqual(chooseBotAction(states[4], ctx));
  });

  it('il Worker si rompe a metà: le richieste in attesa finiscono nel calcolo diretto', async () => {
    const { ctx, states } = game(11);
    let w!: FakeWorker;
    const engine = createEngineClient({ worker: () => (w = new FakeWorker()) });
    await engine.ready;
    w.terminate(); // non risponderà più
    const p = engine.botAction(states[8], ctx);
    w.onerror?.(new Error('rotto'));
    expect(await p).toEqual(chooseBotAction(states[8], ctx));
    expect(engine.mode).toBe('direct');
  });
});
