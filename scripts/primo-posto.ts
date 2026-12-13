// Vantaggio del primo posto (ciclo 3, L11): stesse partite tra computer con regole diverse.
// Semi fissi, tre città, livelli e caratteri a rotazione e posti ruotati (scripts/lib/laboratorio.ts).
//
// Uso: npm run primo-posto -- [--semi 400] [--giocatori 4,3] [--varianti classica,campagna,...] [--uscita file.json]
//   --semi N       semi per città (400 = 1.200 partite per variante e numero di giocatori)
//   --varianti     sottoinsieme delle varianti qui sotto (per farle girare in parallelo)
//   --uscita       file JSON con i riassunti (per unire più giri)
// Stampa una tabella in Markdown. Risultati e scelte: docs/bilanciamento-ciclo-3.md.
import { writeFileSync } from 'node:fs';
import type { GameRules } from '../src/engine';
import { runLab, summarize } from './lib/laboratorio';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};

const CITY: Partial<GameRules> = { projects: true, chains: true };

export const VARIANTS: Record<string, { label: string; rules: Partial<GameRules> }> = {
  classica: { label: 'Classica (riferimento)', rules: {} },
  campagna: { label: 'Campagna (progetti + catene, parte equa)', rules: CITY },
  bonus45: { label: 'Campagna + bonus di posto 45 per posto', rules: { ...CITY, seatBonus: 45 } },
  bonus60: { label: 'Campagna + bonus di posto doppio (60 per posto)', rules: { ...CITY, seatBonus: 60 } },
  bonus60dividendi3: { label: 'Campagna + bonus 60 + dividendi dal giro 3', rules: { ...CITY, seatBonus: 60, projectDividendFrom: 3 } },
  dividendi3: { label: 'Campagna + dividendi dal giro 3', rules: { ...CITY, projectDividendFrom: 3 } },
  equa2: { label: 'Campagna + parte equa per 2 giri', rules: { ...CITY, projectFairRounds: 2 } },
  dividendi3equa2: { label: 'Campagna + dividendi dal giro 3 + parte equa per 2 giri', rules: { ...CITY, projectDividendFrom: 3, projectFairRounds: 2 } },
};

const SEEDS = Number(arg('semi', '400'));
const PLAYERS = arg('giocatori', '4,3').split(',').map(Number);
const names = arg('varianti', Object.keys(VARIANTS).join(',')).split(',');
const OUT = arg('uscita', '');

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const out: Record<string, unknown> = {};
const rows = ['| Variante | Giocatori | Partite | Vittorie del posto 0 | Vittorie per posto | Giri (mediana / 95°) | Fallimenti per partita | Varietà | Versamenti per partita | Senza vincitore |', '|---|---|---|---|---|---|---|---|---|---|'];
for (const name of names) {
  const v = VARIANTS[name];
  if (!v) throw new Error(`variante sconosciuta: ${name}`);
  for (const n of PLAYERS) {
    const t0 = performance.now();
    const run = runLab({ seeds: SEEDS, players: [n], rules: v.rules });
    const s = summarize(run);
    const edge = s.firstSeatEdge[n];
    const perSeat = Array.from({ length: n }, (_, i) => run.games.filter((g) => g.winner === i).length);
    const contributions = run.games.reduce((a, g) => a + g.contributions, 0) / run.games.length;
    out[`${name}/${n}`] = { ...s, perSeat, contributions, seconds: (performance.now() - t0) / 1000 };
    rows.push(`| ${v.label} | ${n} | ${s.games} | ${pct(edge.share)} | ${perSeat.join(' / ')} | ${s.roundsMedian} / ${s.roundsP95} | ${s.bankruptciesPerGame.toFixed(2)} | ${s.varietyPerGame.toFixed(1)} | ${contributions.toFixed(1)} | ${s.unreachable} |`);
    process.stderr.write(`${name} ${n} giocatori: ${pct(edge.share)} (${((performance.now() - t0) / 1000).toFixed(0)} s)\n`);
  }
}
console.log(rows.join('\n'));
if (OUT) writeFileSync(OUT, JSON.stringify(out, null, 1));
