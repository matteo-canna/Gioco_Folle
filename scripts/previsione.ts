// Calibrazione e tempi della previsione economica (C5): vedi scripts/lib/calibrazione.ts.
// Uso: npm run previsione -- [partite] [tabellone]
import { calibrate } from './lib/calibrazione';

const games = Number(process.argv[2] ?? 30);
const board = process.argv[3] ?? 'lago';
const c = calibrate(games, 501, board);
const sorted = [...c.ms].sort((a, b) => a - b);
const q = (x: number) => sorted[Math.min(sorted.length - 1, Math.floor(x * sorted.length))]?.toFixed(2);
console.log(`partite ${games} su ${board}, punti ${c.points}`);
console.log(`dentro 10°-90° a 1 giro: ${((100 * c.inside1) / c.points).toFixed(1)}% (atteso ~80%)`);
console.log(`dentro 10°-90° a 3 giri: ${((100 * c.inside3) / c.points3).toFixed(1)}% su ${c.points3} punti`);
console.log(`deficit a 3 giri: previsto ${c.deficitPredicted.toFixed(1)}, osservato ${c.deficitObserved}`);
console.log(`tempo per previsione (200 campioni): p50 ${q(0.5)} ms, p95 ${q(0.95)} ms`);

