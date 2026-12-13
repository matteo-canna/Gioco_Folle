// Tempi delle parti nuove del ciclo 2 (C17): scelta del computer, previsione, caricamento di un
// salvataggio lungo, salto nel replay, scrittura sicura. Uso: npm run prestazioni -- [file.md]
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, newSave, readSave, type Action, type GameContext, type GameState } from '../src/engine';
import { forecast } from '../src/analysis/forecast';
import { ReplayIndex } from '../src/analysis/replayIndex';
import { botPlans } from '../src/engine/botPlans';
import { safeWrite, type StorageLike } from '../src/progression/safeStore';
import { quantile } from './lib/laboratorio';
import '../src/engine/cityRules'; // regole della campagna (nel gioco: ensureCityRules)

const OUT = process.argv[2] ?? 'docs/prestazioni-ciclo-2.md';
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

for (const city of ['lago', 'alpi', 'venti']) {
  const ctx: GameContext = { board: boardChoice(city).data, cards };
  for (const seed of [1, 2, 3, 4]) {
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

const row = (label: string, xs: number[]) => {
  const s = stats(xs);
  return `| ${label} | ${s.n} | ${s.p50.toFixed(2)} | ${s.p95.toFixed(2)} |`;
};
const md = `# Prestazioni del ciclo 2

Misurate con \`npm run prestazioni\` il ${new Date().toISOString().slice(0, 10)} su ${cpus()[0]?.model ?? 'macchina sconosciuta'} (${cpus().length} core), Node ${process.version}.
12 partite tra 4 computer (Lago, Passo Alpino, Isola dei Venti, semi 1-4) con progetti e catene attivi; la partita più lunga ha ${longest} mosse.
Numeri da contenitore cloud: su un telefono di fascia media aspettarsi tempi 3-6 volte più alti (non misurato).

| Operazione | Campioni | p50 (ms) | p95 (ms) |
|---|---|---|---|
${row('Scelta della mossa del computer (chooseBotAction)', bot)}
${row('Piani del computer (botPlans)', plans)}
${row('Previsione a 1 e 3 giri, 200 campioni (forecast)', fc)}
${row('Caricamento di un salvataggio a fine partita (readSave)', load)}
${row('Scrittura sicura del salvataggio con copia precedente (safeWrite)', write)}
${row('Indice del replay di una partita intera (new ReplayIndex)', index)}
${row('Salto a una mossa qualunque del replay (stateAt)', seek)}
`;
writeFileSync(OUT, md);
console.log(md);
