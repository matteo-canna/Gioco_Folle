// Ingresso per Chromium (scripts/prestazioni-telefono.ts, ciclo 3): una partita tra computer come la
// gioca la pagina, con la mossa del computer e la previsione chieste al motore in background (o
// calcolate nella pagina), battute e ritmo di ogni mossa e, alla fine, l'apertura del replay.
// Misura i blocchi del thread principale (PerformanceObserver "longtask": compiti oltre 50 ms) e il
// tempo di ogni parte sincrona fatta dalla pagina.
import { boardChoice, cards } from '../../src/data';
import { applyAction, createGame, type Action, type GameContext, type GameState } from '../../src/engine';
import { describeStep } from '../../src/engine/beats';
import { paceStep } from '../../src/engine/pace';
import { createEngineClient } from '../../src/analysis/engineClient';
import { localRecord, ResumeWriter } from '../../src/progression/resume';
import '../../src/engine/cityRules';

export interface TurnResult {
  mode: string;
  steps: number;
  longTasks: number[];
  maxSyncMs: number;
  botRoundTrip: number[];
  describe: number[];
  replayOpenMs: number[];
  // ciclo 3 (L13): previsione attesa per intero (ogni 10 mosse) e salvataggio per la ripresa
  forecastMs: number[];
  saveMs: number[];
}

async function turno(useWorker: boolean, seeds: number, maxSteps: number): Promise<TurnResult> {
  const engine = createEngineClient({ worker: useWorker ? () => new Worker('/motore.js') as never : false });
  const mode = await engine.ready;
  const longTasks: number[] = [];
  const obs = new PerformanceObserver((list) => list.getEntries().forEach((e) => longTasks.push(e.duration)));
  obs.observe({ type: 'longtask', buffered: false } as PerformanceObserverInit);
  let maxSyncMs = 0;
  let steps = 0;
  const botRoundTrip: number[] = [];
  const describe: number[] = [];
  const replayOpenMs: number[] = [];
  const forecastMs: number[] = [];
  const saveMs: number[] = [];
  // salvataggio come la pagina: una scrittura ogni 10 mosse si misura per intero (testo + archivio)
  const writer = new ResumeWriter(localStorage, { minGapMs: 0 });
  for (const city of ['lago', 'alpi', 'venti']) {
    const ctx: GameContext = { board: boardChoice(city).data, cards };
    for (let seed = 1; seed <= seeds; seed++) {
      let s: GameState = createGame(['A', 'B', 'C', 'D'].map((name) => ({ name, isBot: true })), ctx, { projects: true, chains: true }, seed);
      const initial = s;
      const actions: Action[] = [];
      while (s.phase !== 'gameOver' && actions.length < maxSteps) {
        const t0 = performance.now();
        const a = await engine.botAction(s, ctx, { key: 'mossa' });
        botRoundTrip.push(performance.now() - t0);
        // come la pagina: previsione del posto 0 dopo ogni mossa, l'ultima richiesta vince
        engine.forecast(s, ctx, 0, {}, { key: 'previsione' }).catch(() => {});
        const t1 = performance.now();
        const next = applyAction(s, a, ctx);
        const t2 = performance.now();
        paceStep(describeStep(s, next, a, ctx, { step: actions.length + 1 }), { speed: 'normale' });
        const t3 = performance.now();
        describe.push(t3 - t2);
        maxSyncMs = Math.max(maxSyncMs, t3 - t1);
        actions.push(a);
        s = next;
        steps++;
        if (actions.length % 10 === 0) {
          const t4 = performance.now();
          writer.push(localRecord('local', city, initial, actions, s, 0));
          saveMs.push(performance.now() - t4);
          const t5 = performance.now();
          await engine.forecast(s, ctx, 0, {}, { key: 'previsione-misura' }).catch(() => null);
          forecastMs.push(performance.now() - t5);
        }
        // un fotogramma: la pagina disegna
        await new Promise((ok) => requestAnimationFrame(() => ok(null)));
      }
      const t = performance.now();
      await engine.replayIndex({ initial, actions }, ctx);
      replayOpenMs.push(performance.now() - t);
    }
  }
  await new Promise((ok) => setTimeout(ok, 100));
  obs.disconnect();
  engine.dispose();
  writer.clear();
  return { mode, steps, longTasks, maxSyncMs, botRoundTrip, describe, replayOpenMs, forecastMs, saveMs };
}

(globalThis as unknown as { __turno: typeof turno }).__turno = turno;
