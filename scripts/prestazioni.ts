// Tempi delle parti nuove del ciclo 2 (C17): scelta del computer, previsione, caricamento di un
// salvataggio lungo, salto nel replay, scrittura sicura. Uso: npm run prestazioni -- [file.md]
// Per i tempi su un telefono lento simulato: npm run prestazioni:telefono
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { measurePerf, PERF_ROWS, quantile } from './lib/prestazioni';

const OUT = process.argv[2] ?? 'docs/prestazioni-ciclo-2.md';
const { samples, longest } = measurePerf();
const row = (label: string, xs: number[]) => `| ${label} | ${xs.length} | ${quantile(xs, 0.5).toFixed(2)} | ${quantile(xs, 0.95).toFixed(2)} |`;
const md = `# Prestazioni del ciclo 2

Misurate con \`npm run prestazioni\` il ${new Date().toISOString().slice(0, 10)} su ${cpus()[0]?.model ?? 'macchina sconosciuta'} (${cpus().length} core), Node ${process.version}.
12 partite tra 4 computer (Lago, Passo Alpino, Isola dei Venti, semi 1-4) con progetti e catene attivi; la partita più lunga ha ${longest} mosse.
Tempi su un telefono lento simulato (Chromium con la CPU rallentata): \`docs/prestazioni-telefono.md\`.

| Operazione | Campioni | p50 (ms) | p95 (ms) |
|---|---|---|---|
${PERF_ROWS.map(([k, label]) => row(label, samples[k])).join('\n')}
`;
writeFileSync(OUT, md);
console.log(md);
