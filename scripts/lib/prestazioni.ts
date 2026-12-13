// Misure dei tempi delle parti nuove del ciclo 2, senza moduli di Node: le usa sia
// scripts/prestazioni.ts (Node) sia scripts/prestazioni-telefono.ts (Chromium con la CPU rallentata).
import { boardChoice, cards } from '../../src/data';
import { applyAction, chooseBotAction, createGame, newSave, readSave, type Action, type GameContext, type GameState } from '../../src/engine';
import { forecast } from '../../src/analysis/forecast';
import { ReplayIndex } from '../../src/analysis/replayIndex';
import { botPlans } from '../../src/engine/botPlans';
import { safeWrite, type StorageLike } from '../../src/progression/safeStore';
import '../../src/engine/cityRules'; // regole della campagna (nel gioco: ensureCityRules)

export function quantile(xs: number[], q: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

export const PERF_ROWS = [
  ['bot', 'Scelta della mossa del computer (chooseBotAction)'],
  ['plans', 'Piani del computer (botPlans)'],
  ['fc', 'Previsione a 1 e 3 giri, 200 campioni (forecast)'],
  ['load', 'Caricamento di un salvataggio a fine partita (readSave)'],
  ['write', 'Scrittura sicura del salvataggio con copia precedente (safeWrite)'],
  ['index', 'Indice del replay di una partita intera (new ReplayIndex)'],
  ['seek', 'Salto a una mossa qualunque del replay (stateAt)'],
] as const;

export type PerfKey = (typeof PERF_ROWS)[number][0];

export interface PerfResult {
  samples: Record<PerfKey, number[]>;
  longest: number;
}

// 4 computer con progetti e catene su ognuna delle città, semi 1..seeds.
export function measurePerf(seeds = 4, cities: readonly string[] = ['lago', 'alpi', 'venti']): PerfResult {
  const time = (fn: () => void) => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  };
  const stats = (xs: number[]) => ({ n: xs.length, p50: quantile(xs, 0.5), p95: quantile(xs, 0.95) });

  const bot: number[] = [];
  const plans: number[] = [];
  const fc: number[] = [];
  const load: number[] = [];
  const seek: number[] = [];
  const write: number[] = [];
  const index: number[] = [];
  let longest = 0;

  for (const city of cities) {
    const ctx: GameContext = { board: boardChoice(city).data, cards };
    for (let seed = 1; seed <= seeds; seed++) {
      let s: GameState = createGame(['A', 'B', 'C', 'D'].map((name) => ({ name, isBot: true })), ctx, { projects: true, chains: true }, seed);
      const initial = s;
      const actions: Action[] = [];
      while (s.phase !== 'gameOver' && actions.length < 20000) {
        let a: Action = { type: 'endTurn' };
        bot.push(time(() => (a = chooseBotAction(s, ctx))));
        if (actions.length % 10 === 0) plans.push(time(() => botPlans(s, ctx, s.current)));
        if (actions.length % 25 === 0 && s.phase !== 'gameOver') fc.push(time(() => forecast(s, ctx, s.current)));
        s = applyAction(s, a, ctx);
        actions.push(a);
      }
      longest = Math.max(longest, actions.length);
      const file = { ...newSave(initial, city), actions, state: s };
      const text = JSON.stringify(file);
      load.push(time(() => readSave(JSON.parse(text), ctx, 0)));
      const store = new Map<string, string>();
      const fake: StorageLike = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) };
      safeWrite(fake, 'sdrogopoli-partita', JSON.stringify(newSave(initial, city)));
      write.push(time(() => safeWrite(fake, 'sdrogopoli-partita', text)));
      let idx!: ReplayIndex;
      index.push(time(() => (idx = new ReplayIndex({ initial, actions }, ctx))));
      for (let k = 0; k < 40; k++) {
        const i = Math.floor(((k * 7919) % 1000) / 1000 * idx.length);
        seek.push(time(() => idx.stateAt(i)));
      }
    }
  }
  return { samples: { bot, plans, fc, load, write, index, seek }, longest };
}
