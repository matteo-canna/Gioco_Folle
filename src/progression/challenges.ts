// Sfide e record personali (C10): un calendario locale a cicli di quattro settimane, una sfida al
// giorno. Separato dal campionato a 8 partite (src/ui/league.ts) e dalle missioni settimanali.
// Date: l'interfaccia passa "now" e lo scarto dell'ora locale (minuti), così ora legale, cambio di
// mese e d'anno non dipendono dal fuso del dispositivo. I calcoli sui giorni sono fatti su date di
// calendario (YYYY-MM-DD), mai su ore.
import { CONTENT_VERSION, CYCLE2_DATA_VERSION, type ChallengeAttempt, type ChallengeDef, type ChallengeProgress, type CityId, type StageDef, type StageGoal, type StageOutcome } from '../contracts/cycle2';
import { createGame, netWorth, openRound, cityOf, type GameContext, type GameRules, type GameState } from '../engine';

// Lunedì 1° gennaio 2024: inizio del primo ciclo.
const ANCHOR = Date.UTC(2024, 0, 1);
const DAY = 86_400_000;
export const CYCLE_DAYS = 28;
export const MAX_ATTEMPTS = 300;

// Le combinazioni di obiettivo e regole (almeno dodici).
export const COMBOS: readonly { id: string; goal: StageGoal; rules: Partial<GameRules>; maxRounds: number }[] = [
  { id: 'patrimonio-rapido', goal: { kind: 'worth', min: 2400, when: 'any' }, rules: { sprintDie: true }, maxRounds: 12 },
  { id: 'rendite-pure', goal: { kind: 'rentReceived', min: 500 }, rules: {}, maxRounds: 15 },
  { id: 'costruttore', goal: { kind: 'houses', min: 8, when: 'any' }, rules: { quickStart: true }, maxRounds: 14 },
  { id: 'aste-segrete', goal: { kind: 'auctionsWon', min: 2 }, rules: { secretAuctions: true }, maxRounds: 12 },
  { id: 'mercante', goal: { kind: 'trades', min: 1 }, rules: { quickStart: true }, maxRounds: 12 },
  { id: 'cassa-sana', goal: { kind: 'cash', min: 1200, when: 'end' }, rules: { wealthTax: true }, maxRounds: 12 },
  { id: 'sopravvivenza', goal: { kind: 'survive' }, rules: { startingMoney: 700, events: true }, maxRounds: 12 },
  { id: 'quartieri', goal: { kind: 'groups', count: 2, when: 'any' }, rules: { quickStart: true, fastAuctions: true }, maxRounds: 16 },
  { id: 'senza-ipoteche', goal: { kind: 'noMortgage' }, rules: { loans: true }, maxRounds: 14 },
  { id: 'vittoria-lampo', goal: { kind: 'win' }, rules: { sprintDie: true, quickStart: true }, maxRounds: 10 },
  { id: 'mercato-ruota', goal: { kind: 'worth', min: 2200, when: 'end' }, rules: { wheel: true }, maxRounds: 15 },
  { id: 'progetti', goal: { kind: 'project', projectId: '*', stage: 1 }, rules: { projects: true }, maxRounds: 14 },
  { id: 'catene', goal: { kind: 'chains', min: 1 }, rules: { chains: true, events: true }, maxRounds: 14 },
];

const CITIES: CityId[] = ['lago', 'alpi', 'venti'];

function pad(n: number, w = 2): string {
  return String(n).padStart(w, '0');
}

// Data locale "YYYY-MM-DD": now in UTC più lo scarto dell'ora locale (minuti, es. 60 in inverno a Roma).
export function localDate(now: Date, offsetMinutes = 0): string {
  const d = new Date(now.getTime() + offsetMinutes * 60_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return NaN;
  return Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - ANCHOR) / DAY);
}

function dateOf(day: number): string {
  const d = new Date(ANCHOR + day * DAY);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// Ciclo di quattro settimane di una data: anno del suo inizio, numero nell'anno (1-14), giorno (1-28).
export function cycleOf(date: string): { year: number; cycle: number; day: number; start: string } | null {
  const n = dayNumber(date);
  if (!Number.isFinite(n) || n < 0) return null;
  const idx = Math.floor(n / CYCLE_DAYS);
  const startDay = idx * CYCLE_DAYS;
  const start = dateOf(startDay);
  const year = Number(start.slice(0, 4));
  // primo ciclo che inizia in quell'anno
  const firstOfYear = Math.ceil(dayNumber(`${year}-01-01`) / CYCLE_DAYS);
  return { year, cycle: idx - firstOfYear + 1, day: n - startDay + 1, start };
}

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// Sfida di un giorno (data locale). Stesso id e stessa versione dei contenuti = stessa sfida.
export function challengeFor(date: string, contentVersion = CONTENT_VERSION): ChallengeDef | null {
  const c = cycleOf(date);
  if (!c) return null;
  const id = `${c.year}-${pad(c.cycle)}-${pad(c.day)}`;
  const h = hash(`${id}@${contentVersion}`);
  // nel ciclo ogni combinazione esce almeno due volte: si ruota con uno scarto che dipende dal ciclo
  const combo = COMBOS[(c.day - 1 + (hash(`${c.year}-${c.cycle}`) % COMBOS.length)) % COMBOS.length];
  const boardId = CITIES[h % CITIES.length];
  let goal = combo.goal;
  if (goal.kind === 'project' && goal.projectId === '*') goal = { ...goal, projectId: { lago: 'lago-mercato', alpi: 'alpi-stazione', venti: 'venti-faro' }[boardId] };
  return { id, contentVersion, boardId, combo: combo.id, goal, rules: { ...combo.rules }, seed: h % 1_000_000, maxRounds: combo.maxRounds, date };
}

// Chiave di equivalenza: due prove si confrontano solo se sfida, versione e regole coincidono.
export function equivalenceKey(def: ChallengeDef): string {
  const rules = Object.entries(def.rules).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(',');
  return `${def.id}@${def.contentVersion}#${hash(rules + JSON.stringify(def.goal)).toString(36)}`;
}

// La sfida come "tappa" per riusare la valutazione della campagna (StageTracker / evaluateStage).
export function challengeStage(def: ChallengeDef): StageDef {
  return { id: `sfida-${def.id}`, chapter: def.boardId, boardId: def.boardId, order: 1, lesson: 'liquidita', main: def.goal, optional: [{ kind: 'survive' }, { kind: 'noMortgage' }], maxRounds: def.maxRounds, setup: { seed: def.seed, rules: def.rules }, opponents: [], next: [], requires: [] };
}

export function createChallengeGame(def: ChallengeDef, ctx: GameContext, humanName = 'Tu'): GameState {
  if (cityOf(ctx) !== def.boardId) throw new Error(`La sfida ${def.id} si gioca su ${def.boardId}`);
  const s = createGame([{ name: humanName }, { name: 'Bruno', isBot: true, bot: { level: 'normale', style: 'equilibrato' } }, { name: 'Carla', isBot: true, bot: { level: 'normale', style: 'mercante' } }], ctx, { seatBonus: 0, ...def.rules, maxRounds: def.maxRounds }, def.seed);
  return openRound(s, ctx);
}

// Punteggio: obiettivo raggiunto vale 10000 meno 100 per giro usato; in più un decimo del patrimonio.
export function challengeScore(outcome: StageOutcome, worth: number): number {
  return (outcome.main ? 10000 - outcome.rounds * 100 : 0) + Math.max(0, Math.floor(worth / 10));
}

export function emptyChallenges(): ChallengeProgress {
  return { version: CYCLE2_DATA_VERSION, attempts: [], best: {} };
}

// Registra una prova. Il premio si assegna solo se si gioca nel giorno della sfida e una volta per
// sfida; le sfide archiviate restano allenabili senza premio. Stessa partita (gameKey) = niente.
export function recordChallenge(p: ChallengeProgress, def: ChallengeDef, result: { score: number; rounds: number; gameKey: string }, today: string): { progress: ChallengeProgress; rewarded: boolean; delta: number | null } {
  const out = structuredClone(p);
  const eq = equivalenceKey(def);
  if (out.attempts.some((a) => a.gameKey === result.gameKey)) return { progress: out, rewarded: false, delta: null };
  const prevBest = out.best[eq];
  const rewarded = today === def.date && !out.attempts.some((a) => a.challengeId === def.id && a.rewarded);
  const attempt: ChallengeAttempt = { challengeId: def.id, equivalence: eq, score: result.score, rounds: result.rounds, date: today, rewarded, gameKey: result.gameKey };
  out.attempts = [...out.attempts, attempt].slice(-MAX_ATTEMPTS);
  if (!prevBest || result.score > prevBest.score) out.best[eq] = { score: result.score, rounds: result.rounds, date: today };
  return { progress: out, rewarded, delta: prevBest ? result.score - prevBest.score : null };
}

// Storico e record di una sfida (solo prove equivalenti).
export function challengeHistory(p: ChallengeProgress, def: ChallengeDef): { attempts: ChallengeAttempt[]; best: ChallengeProgress['best'][string] | null } {
  const eq = equivalenceKey(def);
  return { attempts: p.attempts.filter((a) => a.equivalence === eq), best: p.best[eq] ?? null };
}

// Archivio: le sfide dei giorni passati del ciclo corrente e di quello prima (giorni senza gioco compresi).
export function challengeArchive(today: string, days = CYCLE_DAYS * 2): ChallengeDef[] {
  const n = dayNumber(today);
  if (!Number.isFinite(n)) return [];
  const out: ChallengeDef[] = [];
  for (let d = Math.max(0, n - days); d < n; d++) {
    const c = challengeFor(dateOf(d));
    if (c) out.push(c);
  }
  return out;
}

export function parseChallenges(raw: unknown): ChallengeProgress {
  const out = emptyChallenges();
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  if (typeof o.version === 'number' && o.version > CYCLE2_DATA_VERSION) return out;
  const ok = (a: unknown): a is ChallengeAttempt => {
    const x = a as ChallengeAttempt;
    return !!x && typeof x.challengeId === 'string' && typeof x.equivalence === 'string' && Number.isFinite(x.score) && Number.isFinite(x.rounds) && typeof x.date === 'string' && typeof x.gameKey === 'string';
  };
  if (Array.isArray(o.attempts)) out.attempts = o.attempts.filter(ok).map((a) => ({ ...a, rewarded: a.rewarded === true })).slice(-MAX_ATTEMPTS);
  if (o.best && typeof o.best === 'object') {
    for (const [k, v] of Object.entries(o.best as Record<string, unknown>)) {
      const b = v as { score?: unknown; rounds?: unknown; date?: unknown };
      if (b && Number.isFinite(b.score) && Number.isFinite(b.rounds) && typeof b.date === 'string') out.best[k] = { score: Number(b.score), rounds: Number(b.rounds), date: b.date };
    }
  }
  return out;
}

// Patrimonio a fine partita del posto 0 (per challengeScore).
export function finalWorth(state: GameState, ctx: GameContext): number {
  return state.players[0].bankrupt ? 0 : netWorth(state, ctx, 0);
}

// Unione di due storici (profilo importato): prove in unione per partita (gameKey), record migliore.
// Idempotente: reimportare lo stesso file non aggiunge niente.
export function mergeChallenges(a: ChallengeProgress, b: ChallengeProgress): ChallengeProgress {
  const out = structuredClone(a);
  const known = new Set(out.attempts.map((x) => x.gameKey));
  const extra = b.attempts.filter((x) => !known.has(x.gameKey));
  out.attempts = [...out.attempts, ...extra].sort((x, y) => x.date.localeCompare(y.date)).slice(-MAX_ATTEMPTS);
  for (const [k, v] of Object.entries(b.best)) {
    const mine = out.best[k];
    if (!mine || v.score > mine.score) out.best[k] = { ...v };
  }
  return out;
}
