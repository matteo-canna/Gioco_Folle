// Scrive gli stati di prova del ciclo 3 in tests/fixtures/ciclo3/ (vedi scripts/lib/stati.ts).
// Uso: npm run stati
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { buildFixtures, FIXTURE_DIR } from './lib/stati';

const t0 = performance.now();
const list = buildFixtures();
mkdirSync(FIXTURE_DIR, { recursive: true });
for (const f of readdirSync(FIXTURE_DIR)) if (f.endsWith('.json')) rmSync(`${FIXTURE_DIR}/${f}`);
for (const f of list) writeFileSync(`${FIXTURE_DIR}/${f.nome}.json`, JSON.stringify(f) + '\n');
writeFileSync(`${FIXTURE_DIR}/elenco.md`, ['# Stati di prova del ciclo 3', '', 'Generati con `npm run stati` (semi fissi, sempre uguali). Caricali nel browser con `loadFixture(page, nome)` da `e2e/stati.ts`.', '', '| Nome | Punto | Cosa mostra |', '|---|---|---|', ...list.map((f) => `| \`${f.nome}\` | ${f.punto ?? '—'} | ${f.descrizione} |`), ''].join('\n'));
console.log(`${list.length} stati in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
