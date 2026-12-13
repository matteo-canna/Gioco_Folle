// Tempi su un telefono lento simulato: le stesse misure di scripts/prestazioni.ts, eseguite in
// Chromium (Playwright, già installato) con la CPU rallentata 4 volte (telefono di fascia media) e
// 6 volte (telefono economico) tramite il protocollo di DevTools. Non è un telefono vero: rallenta
// il calcolo, non la memoria o la grafica.
// Uso: npm run prestazioni:telefono -- [file.md]
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { PERF_ROWS, quantile, type PerfResult } from './lib/prestazioni';

const OUT = process.argv[2] ?? 'docs/prestazioni-telefono.md';
const RATES = [1, 4, 6] as const;
const SEEDS = 2;
// soglie: oltre questi tempi una mossa del computer o un salto nel replay si notano
const BUDGET_MS: Partial<Record<string, number>> = { bot: 50, plans: 16, fc: 50, load: 100, write: 50, index: 1000, seek: 50 };

const dir = mkdtempSync(join(tmpdir(), 'prestazioni-'));
const bundle = join(dir, 'perf.js');
await build({ entryPoints: ['scripts/lib/prestazioniBrowser.ts'], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', outfile: bundle, logLevel: 'warning' });
const code = readFileSync(bundle, 'utf8');

const browser = await chromium.launch();
const results: Record<number, PerfResult> = {};
for (const rate of RATES) {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>prestazioni</title>');
  await page.addScriptTag({ content: code });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  results[rate] = await page.evaluate((seeds) => (globalThis as unknown as { __perf: (s: number) => PerfResult }).__perf(seeds), SEEDS);
  await page.close();
  process.stderr.write(`CPU ÷${rate}: fatto\n`);
}
await browser.close();

const f = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '—');
const header = `| Operazione | ${RATES.map((r) => (r === 1 ? 'Chromium p50 / p95' : `CPU ÷${r} p50 / p95`)).join(' | ')} | Soglia | Esito a ÷6 |`;
const rows = PERF_ROWS.map(([k, label]) => {
  const cells = RATES.map((r) => `${f(quantile(results[r].samples[k], 0.5))} / ${f(quantile(results[r].samples[k], 0.95))}`);
  const budget = BUDGET_MS[k] ?? Infinity;
  const ok = quantile(results[6].samples[k], 0.95) <= budget;
  return `| ${label} | ${cells.join(' | ')} | ${budget} ms | ${ok ? 'ok' : 'da alleggerire'} |`;
});
const md = `# Prestazioni su un telefono lento simulato

Misurate con \`npm run prestazioni:telefono\` il ${new Date().toISOString().slice(0, 10)} su ${cpus()[0]?.model ?? 'macchina sconosciuta'}.
Stesse misure di \`docs/prestazioni-ciclo-2.md\`, eseguite in Chromium con la CPU rallentata 4 volte (telefono di
fascia media) e 6 volte (telefono economico). ${SEEDS * 3} partite tra 4 computer con progetti e catene; la più lunga
ha ${results[1].longest} mosse. Tempi in millisecondi. La soglia è il tempo oltre cui l'attesa si nota (una mossa del
computer, un salto nel replay) o, per l'indice del replay, il tempo di apertura accettabile.
Limiti: rallenta solo il calcolo, non memoria, grafica 3D o rete; un telefono vero va comunque provato.
L'indice del replay si costruisce a pezzi con \`ReplayIndex.build\` (al massimo 8 ms alla volta): il tempo totale
resta questo ma la pagina non si blocca.

${header}
|---|${RATES.map(() => '---|').join('')}---|---|
${rows.join('\n')}
`;
writeFileSync(OUT, md);
console.log(md);
