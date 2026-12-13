// Laboratorio di simulazione (C16) e confronto computer con e senza piani (C6).
// Separato dalla suite veloce: si lancia a mano.
//
// Uso: npm run laboratorio -- [--semi 100] [--piani 30] [--profondi 10] [--riferimento docs/laboratorio-ciclo-2.json] [--uscita docs/laboratorio-ciclo-2]
//   --semi N         semi per città e numero di giocatori (3 città × 3 numeri × N; 100 = 900 partite)
//                    giocate due volte: regole classiche e regole della campagna (progetti + catene)
//   --piani N        semi per città nel confronto con e senza piani (coppie di partite)
//   --riferimento F  rapporto JSON di un giro precedente da confrontare
//   --uscita P       prefisso dei file scritti (.md e .json)
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { comparePlans, runLab, summarize, type LabRun, type LabSummary, type PlanComparison } from './lib/laboratorio';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const SEEDS = Number(arg('semi', '100'));
const PLAN_SEEDS = Number(arg('piani', '30'));
// ciclo 3: partite con i controlli profondi (battute e vista privata a ogni mossa), per città e giocatori
const DEEP_SEEDS = Number(arg('profondi', '10'));
const REF = arg('riferimento', '');
const OUT = arg('uscita', 'docs/laboratorio-ciclo-2');

const t0 = performance.now();
const tick = (label: string) => (done: number, total: number) => {
  if (done % 100 === 0 || done === total) process.stderr.write(`${label}: ${done}/${total}\n`);
};
const classic = runLab({ seeds: SEEDS }, tick('classica'));
const campaign = runLab({ seeds: SEEDS, rules: { projects: true, chains: true } }, tick('campagna'));
const plans = comparePlans(PLAN_SEEDS);
const deep = runLab({ seeds: DEEP_SEEDS, rules: { projects: true, chains: true, secretGoals: true, secretAuctions: true }, deep: true }, tick('controlli profondi'));
const totalMs = performance.now() - t0;

const sClassic = summarize(classic);
const sCampaign = summarize(campaign);
const reference: { classic?: LabSummary; campaign?: LabSummary } | null = REF ? JSON.parse(readFileSync(REF, 'utf8')) : null;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const n1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '—');
const rate = (r: { wins: number; seats: number }) => (r.seats ? pct(r.wins / r.seats) : '—');

function table(s: LabSummary, ref?: LabSummary): string {
  const row = (label: string, v: string, r?: string) => `| ${label} | ${v} |${ref ? ` ${r ?? '—'} |` : ''}`;
  const lines = [
    `| Misura | Valore |${ref ? ' Riferimento |' : ''}`,
    `|---|---|${ref ? '---|' : ''}`,
    row('Partite', String(s.games), ref && String(ref.games)),
    row('Finite con un vincitore', String(s.finished), ref && String(ref.finished)),
    row(`Senza vincitore entro 150 giri (obiettivo irraggiungibile)`, String(s.unreachable), ref && String(ref.unreachable)),
    row('Durata in giri: mediana / 95° percentile', `${s.roundsMedian} / ${s.roundsP95}`, ref && `${ref.roundsMedian} / ${ref.roundsP95}`),
    row('Tempo di calcolo per partita: mediana / 95° (ms)', `${n1(s.msMedian)} / ${n1(s.msP95)}`, ref && `${n1(ref.msMedian)} / ${n1(ref.msP95)}`),
    row('Scambi per partita', n1(s.tradesPerGame), ref && n1(ref.tradesPerGame)),
    row('Aste per partita', n1(s.auctionsPerGame), ref && n1(ref.auctionsPerGame)),
    row('Fallimenti per partita', n1(s.bankruptciesPerGame), ref && n1(ref.bankruptciesPerGame)),
    row('Tipi di mossa usati per partita (varietà)', n1(s.varietyPerGame), ref && n1(ref.varietyPerGame)),
    row('Anomalie (mosse rifiutate, invarianti, pagamenti, blocchi)', String(s.anomalies), ref && String(ref.anomalies)),
  ];
  return lines.join('\n');
}

function seats(s: LabSummary): string {
  const out = ['| Giocatori | Vittorie per posto | Quota del primo posto | Attesa |', '|---|---|---|---|'];
  for (const [n, w] of Object.entries(s.winsBySeat)) {
    const e = s.firstSeatEdge[Number(n)];
    out.push(`| ${n} | ${w.join(' / ')} | ${pct(e.share)} | ${pct(e.expected)} |`);
  }
  return out.join('\n');
}

function levels(s: LabSummary): string {
  const out = ['| Livello o carattere | Vittorie / posti | Quota |', '|---|---|---|'];
  for (const [k, v] of Object.entries(s.winsByLevel)) out.push(`| livello ${k} | ${v.wins} / ${v.seats} | ${rate(v)} |`);
  for (const [k, v] of Object.entries(s.winsByStyle)) out.push(`| carattere ${k} | ${v.wins} / ${v.seats} | ${rate(v)} |`);
  return out.join('\n');
}

function anomalies(run: LabRun): string {
  if (!run.anomalies.length) return 'Nessuna anomalia.';
  return run.anomalies
    .slice(0, 20)
    .map((a) => `- ${a.kind} su ${a.city}, ${a.players} giocatori, seme ${a.seed}, mossa ${a.step}: ${a.detail}. Ultime mosse: ${a.last.map((x) => x.type).join(', ')}`)
    .join('\n');
}

function planTable(p: PlanComparison): string {
  return [
    '| Misura | Con piani | Senza piani |',
    '|---|---|---|',
    `| Vittorie / posti | ${p.withPlans.wins} / ${p.withPlans.seats} (${rate(p.withPlans)}) | ${p.withoutPlans.wins} / ${p.withoutPlans.seats} (${rate(p.withoutPlans)}) |`,
    `| Fallimenti / posti | ${p.withPlans.bankrupt} / ${p.withPlans.seats} | ${p.withoutPlans.bankrupt} / ${p.withoutPlans.seats} |`,
    `| Contributi ai progetti (totale) | ${p.withPlans.contributions} | 0 |`,
    `| Durata mediana (giri), partite miste / tutti senza piani | ${p.roundsMedian} | ${p.roundsMedianBaseline} |`,
    `| Tipi di mossa per partita, miste / tutti senza piani | ${n1(p.variety)} | ${n1(p.varietyBaseline)} |`,
  ].join('\n');
}

const md = `# Laboratorio di simulazione del ciclo ${/ciclo-(\d+)/.exec(OUT)?.[1] ?? '2'}

Generato con \`npm run laboratorio -- --semi ${SEEDS} --piani ${PLAN_SEEDS} --profondi ${DEEP_SEEDS}${REF ? ` --riferimento ${REF}` : ''} --uscita ${OUT}\` il ${new Date().toISOString().slice(0, 10)}.
Macchina: ${cpus()[0]?.model ?? 'sconosciuta'} (${cpus().length} core), Node ${process.version}. Tempo totale: ${(totalMs / 1000).toFixed(0)} s.

Partite tra computer con semi fissi (da 1 a ${SEEDS}) su Lago, Passo Alpino e Isola dei Venti, con 2, 3 e 4 giocatori.
Livelli (facile, normale, difficile) e caratteri (equilibrato, costruttore, collezionista, prudente, mercante) ruotano
con il seme, così ogni configurazione siede in ogni posto. Nessun limite di giri della regola: si gioca fino a un
vincitore, al massimo 150 giri. Dopo ogni mossa si controllano le invarianti di \`src/analysis/invariants.ts\`.

## Regole classiche (${sClassic.games} partite)

${table(sClassic, reference?.classic)}

${seats(sClassic)}

${levels(sClassic)}

Anomalie:

${anomalies(classic)}

## Regole della campagna: progetti cittadini e catene di eventi (${sCampaign.games} partite)

${table(sCampaign, reference?.campaign ?? sClassic)}

${reference?.campaign ? '' : 'Riferimento: le stesse partite con le regole classiche.\n'}
${seats(sCampaign)}

${levels(sCampaign)}

Anomalie:

${anomalies(campaign)}

## Computer con e senza piani (C6)

${plans.games} coppie di partite (${PLAN_SEEDS} semi per città), 4 computer normali con caratteri diversi e regole della
campagna attive: due con piani e due senza, a posti alternati. Il riferimento sono le stesse partite con tutti senza piani.

${planTable(plans)}

## Controlli profondi del ciclo 3: battute e vista privata

${deep.games.length} partite (${DEEP_SEEDS} semi per città e numero di giocatori) con progetti, catene, obiettivi segreti e aste
segrete: a ogni mossa si controlla che le battute di \`describeStep\` tornino con lo stato (soldi, piatto, passaggi di
proprietà, momenti forti, id) e che la vista privata di chi muove dica il vero senza segreti degli altri
(\`checkBeats\`, \`checkPrivateView\` in \`src/analysis/invariants.ts\`). Mosse controllate: ${deep.games.reduce((a, g) => a + g.actions, 0)}.

Anomalie:

${anomalies(deep)}
`;

writeFileSync(`${OUT}.md`, md);
writeFileSync(`${OUT}.json`, JSON.stringify({ seeds: SEEDS, planSeeds: PLAN_SEEDS, classic: sClassic, campaign: sCampaign, plans, deep: { games: deep.games.length, actions: deep.games.reduce((a, g) => a + g.actions, 0), anomalies: deep.anomalies }, anomalies: { classic: classic.anomalies, campaign: campaign.anomalies } }, null, 1));
console.log(md);
