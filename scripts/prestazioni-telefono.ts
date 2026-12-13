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

// Ciclo 3 (L4): la partita come la gioca la pagina, con e senza motore in background. Il Worker ha
// bisogno di un indirizzo vero: le due parti si servono da un sito finto con page.route.
const turnBundle = join(dir, 'turno.js');
const workerBundle = join(dir, 'motore.js');
await build({ entryPoints: ['scripts/lib/turnoBrowser.ts'], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', outfile: turnBundle, logLevel: 'warning' });
await build({ entryPoints: ['src/analysis/engineWorker.ts'], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', outfile: workerBundle, logLevel: 'warning' });
const TURN_RATES = [4, 6] as const;
const TURN_SEEDS = 1;
const TURN_STEPS = 400;
interface TurnResult {
  mode: string;
  steps: number;
  longTasks: number[];
  maxSyncMs: number;
  botRoundTrip: number[];
  describe: number[];
  replayOpenMs: number[];
}
const turns: { rate: number; worker: boolean; r: TurnResult }[] = [];

const browser = await chromium.launch();
for (const rate of TURN_RATES) {
  for (const worker of [false, true]) {
    const page = await browser.newPage();
    await page.route('http://prova.local/**', (route) => {
      const url = route.request().url();
      if (url.endsWith('/turno.js')) return route.fulfill({ contentType: 'text/javascript', body: readFileSync(turnBundle, 'utf8') });
      if (url.endsWith('/motore.js')) return route.fulfill({ contentType: 'text/javascript', body: readFileSync(workerBundle, 'utf8') });
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>turno</title><script src="/turno.js"></script>' });
    });
    await page.goto('http://prova.local/');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const r = await page.evaluate(([w, seeds, steps]) => (globalThis as unknown as { __turno: (w: boolean, s: number, n: number) => Promise<TurnResult> }).__turno(w as boolean, seeds as number, steps as number), [worker, TURN_SEEDS, TURN_STEPS] as const);
    turns.push({ rate, worker, r });
    await page.close();
    process.stderr.write(`turno CPU ÷${rate} ${worker ? 'con' : 'senza'} motore in background: fatto (${r.mode})\n`);
  }
}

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

## Turno del computer con il motore in background (ciclo 3)

La partita come la gioca la pagina: ${TURN_SEEDS * 3} partite tra 4 computer con progetti e catene, al più ${TURN_STEPS}
mosse ciascuna. A ogni mossa la pagina chiede la mossa del computer e la previsione del posto 0 al motore
(\`createEngineClient\`), applica la mossa, calcola battute e ritmo (\`describeStep\`, \`paceStep\`) e aspetta un
fotogramma; a fine partita apre il replay (\`engine.replayIndex\`). "Blocchi" sono i compiti del thread principale
oltre 50 ms (PerformanceObserver \`longtask\`); "parte sincrona" è il tempo più lungo passato dalla pagina in una
mossa (applyAction + battute + ritmo). Senza Worker la previsione e l'indice del replay si calcolano nella pagina
(l'indice a pezzi da 8 ms).

| CPU | Motore | Modo | Mosse | Blocchi > 50 ms | Blocco più lungo | Parte sincrona max | Mossa del computer p50 / p95 | describeStep p50 / p95 | Previsione p50 / p95 | Salvataggio p50 / p95 | Apertura replay |
|---|---|---|---|---|---|---|---|---|---|---|---|
${turns
  .map(({ rate, worker, r }) => `| ÷${rate} | ${worker ? 'Worker' : 'pagina'} | ${r.mode} | ${r.steps} | ${r.longTasks.length} | ${r.longTasks.length ? f(Math.max(...r.longTasks)) : '—'} | ${f(r.maxSyncMs)} | ${f(quantile(r.botRoundTrip, 0.5))} / ${f(quantile(r.botRoundTrip, 0.95))} | ${f(quantile(r.describe, 0.5))} / ${f(quantile(r.describe, 0.95))} | ${f(quantile(r.forecastMs, 0.5))} / ${f(quantile(r.forecastMs, 0.95))} | ${f(quantile(r.saveMs, 0.5))} / ${f(quantile(r.saveMs, 0.95))} | ${r.replayOpenMs.map(f).join(', ')} |`)
  .join('\n')}

Campioni per riga: mossa del computer e describeStep una volta per mossa; previsione (attesa per intero, 200
simulazioni) e salvataggio per la ripresa (\`ResumeWriter\`: testo del record + \`localStorage\` con copia
precedente) una volta ogni 10 mosse; replay una volta per partita. Con il motore in background la previsione non
occupa la pagina (il tempo è l'attesa del risultato); nella pagina blocca per tutta la sua durata.
`;
writeFileSync(OUT, md);
console.log(md);
