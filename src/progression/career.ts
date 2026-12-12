// Carriera: punti esperienza (XP), livelli, statistiche per mappa, missioni settimanali e premi
// estetici. Tutto puro: niente DOM, orologio o archiviazione (data e scarto orario arrivano da fuori).
//
// Per non contare due volte la stessa cosa:
//  - ogni partita ha una chiave (careerGameKey): una partita già registrata non dà altri XP
//    (riprendere lo stesso salvataggio o riaprire il riepilogo non cambia nulla);
//  - i contatori sono tenuti per dispositivo ("sorgente") e l'unione di due profili prende il
//    massimo per ogni sorgente: reimportare lo stesso profilo non raddoppia nulla, importare quello
//    di un altro dispositivo somma davvero.
// Niente XP a computer, spettatori e replay.
import { completeGroups, netWorth, type GameContext, type GameState, type PlayerStats } from '../engine';
import { earnedCosmetics } from './cosmetics';
import { applyGameToWeek, mergeWeekly, missionsForWeek, weekId, type MissionGameInput, type WeeklyState } from './weekly';

export const CAREER_VERSION = 1;

// XP di una partita (soglie semplici, vedi docs/integrazione-logica.md):
export const XP_GAME = 40; // partita conclusa
export const XP_WIN = 60; // vittoria (anche della squadra)
export const XP_PER_GROUP = 15; // ogni quartiere completo a fine partita, al massimo 4
export const XP_GROUP_MAX = 4;
export const XP_PER_100_RENT = 2; // ogni 100 di affitti incassati, al massimo 40 XP
export const XP_RENT_MAX = 40;
export const XP_PER_HOUSE = 1; // ogni casa costruita, al massimo 20 XP
export const XP_HOUSE_MAX = 20;
// partite molto corte (meno di MIN_ROUNDS giri) danno metà XP
export const MIN_ROUNDS = 5;
export const MAX_LEVEL = 50;
// chiavi delle partite ricordate per non registrarle due volte
export const MAX_RECORDED = 200;

// Statistiche di una mappa (per qualunque id di tabellone).
export interface MapStats {
  games: number;
  wins: number;
  bestWorth: number;
  rentReceived: number;
  groups: number;
  built: number;
}

// Contatori di un dispositivo: crescono soltanto.
export interface SourceTally {
  xp: number;
  missions: number;
  fullWeeks: number;
  maps: Record<string, MapStats>;
}

export interface Career {
  version: number;
  // dispositivo che scrive i propri contatori (deciso alla prima partita registrata)
  source: string;
  sources: Record<string, SourceTally>;
  // chiavi delle ultime partite registrate
  recorded: string[];
  weekly?: WeeklyState;
  // premi estetici ottenuti, in ordine di arrivo
  rewards: string[];
  // ultima partita registrata su questo dispositivo e cosa ha dato (per il riepilogo)
  last?: { key: string; gain: CareerGain };
}

export function emptyCareer(): Career {
  return { version: CAREER_VERSION, source: '', sources: {}, recorded: [], rewards: [] };
}

function emptyTally(): SourceTally {
  return { xp: 0, missions: 0, fullWeeks: 0, maps: {} };
}

export function emptyMapStats(): MapStats {
  return { games: 0, wins: 0, bestWorth: 0, rentReceived: 0, groups: 0, built: 0 };
}

// ---------- livelli ----------

// XP totali per arrivare al livello "level" (livello 1 = 0 XP; 2 = 100; 3 = 300; 4 = 600…).
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 50 * l * (l - 1);
}

export function levelFor(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpForLevel(l + 1)) l++;
  return l;
}

export interface LevelView {
  level: number;
  xp: number;
  // XP dentro il livello attuale e quanti ne servono per il prossimo (0 al livello massimo)
  into: number;
  span: number;
}

export function levelView(xp: number): LevelView {
  const level = levelFor(xp);
  const base = xpForLevel(level);
  const span = level >= MAX_LEVEL ? 0 : xpForLevel(level + 1) - base;
  return { level, xp, into: xp - base, span };
}

// ---------- somme tra dispositivi ----------

export function totalXp(c: Career): number {
  return Object.values(c.sources).reduce((sum, t) => sum + t.xp, 0);
}

function totalOf(c: Career, key: 'missions' | 'fullWeeks'): number {
  return Object.values(c.sources).reduce((sum, t) => sum + t[key], 0);
}

// Statistiche per mappa sommate su tutti i dispositivi (il patrimonio migliore è il massimo).
export function mapStats(c: Career): Record<string, MapStats> {
  const out: Record<string, MapStats> = {};
  for (const t of Object.values(c.sources)) {
    for (const [board, m] of Object.entries(t.maps)) {
      const o = (out[board] ??= emptyMapStats());
      o.games += m.games;
      o.wins += m.wins;
      o.bestWorth = Math.max(o.bestWorth, m.bestWorth);
      o.rentReceived += m.rentReceived;
      o.groups += m.groups;
      o.built += m.built;
    }
  }
  return out;
}

// Riepilogo pronto per la schermata della carriera.
export interface CareerSummary extends LevelView {
  missions: number;
  fullWeeks: number;
  maps: Record<string, MapStats>;
  rewards: string[];
}

export function careerSummary(c: Career | undefined): CareerSummary {
  const career = c ?? emptyCareer();
  return { ...levelView(totalXp(career)), missions: totalOf(career, 'missions'), fullWeeks: totalOf(career, 'fullWeeks'), maps: mapStats(career), rewards: [...career.rewards] };
}

// ---------- registrare una partita ----------

// Chiave di una partita finita per un posto: uguale ogni volta che si riapre lo stesso salvataggio.
export function careerGameKey(state: GameState, seat: number): string {
  const names = state.players.map((p) => p.name).join('|');
  let h = 2166136261;
  for (const ch of names) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return [state.seed ?? 0, h >>> 0, state.round, state.eventCount, state.winner ?? '-', seat].join(':');
}

export interface CareerGameInput {
  state: GameState;
  ctx: GameContext;
  seat: number;
  stats: PlayerStats;
  // id del tabellone (qualunque, anche dell'editor)
  boardId: string;
  // data della fine partita e scarto dell'ora locale in minuti (per la settimana)
  now: Date;
  offsetMinutes?: number;
  // true per chi guarda soltanto o per una partita rivista: niente XP
  spectator?: boolean;
  replay?: boolean;
}

export interface CareerGain {
  // false se la partita non conta (computer, spettatore, replay, già registrata, non finita)
  counted: boolean;
  xp: number;
  levelBefore: number;
  levelAfter: number;
  // missioni completate con questa partita
  missions: string[];
  // nuovi premi estetici
  rewards: string[];
}

// XP di una partita, senza missioni.
export function gameXp(input: Pick<CareerGameInput, 'state' | 'ctx' | 'seat' | 'stats'>): number {
  const { state, ctx, seat, stats } = input;
  const won = state.winner !== null && (state.winner === seat || (!!state.rules?.teams && state.players[state.winner]?.team !== undefined && state.players[state.winner].team === state.players[seat]?.team));
  const groups = state.players[seat]?.bankrupt ? 0 : completeGroups(state, ctx, seat);
  let xp = XP_GAME + (won ? XP_WIN : 0);
  xp += Math.min(XP_GROUP_MAX, groups) * XP_PER_GROUP;
  xp += Math.min(XP_RENT_MAX, Math.floor(stats.rentReceived / 100) * XP_PER_100_RENT);
  xp += Math.min(XP_HOUSE_MAX, stats.built * XP_PER_HOUSE);
  if (state.round < MIN_ROUNDS) xp = Math.floor(xp / 2);
  return xp;
}

// Registra una partita finita. Restituisce la carriera aggiornata (nuovo oggetto) e cosa si è
// guadagnato. Se la partita non conta, la carriera torna identica.
export function recordCareerGame(career: Career | undefined, input: CareerGameInput): { career: Career; gain: CareerGain } {
  const c = cloneCareer(career ?? emptyCareer());
  const xpBefore = totalXp(c);
  const none: CareerGain = { counted: false, xp: 0, levelBefore: levelFor(xpBefore), levelAfter: levelFor(xpBefore), missions: [], rewards: [] };
  const { state, ctx, seat, stats } = input;
  const player = state.players[seat];
  if (!player || player.isBot || input.spectator || input.replay || state.phase !== 'gameOver') return { career: c, gain: none };
  const key = careerGameKey(state, seat);
  if (c.recorded.includes(key)) return { career: c, gain: none };
  c.recorded = [...c.recorded, key].slice(-MAX_RECORDED);
  // il dispositivo prende come nome la prima partita che registra: niente numeri a caso
  if (!c.source) c.source = `d${key}`;
  const tally = (c.sources[c.source] ??= emptyTally());

  const won = state.winner === seat || (!!state.rules?.teams && state.winner !== null && state.players[state.winner]?.team === player.team);
  const groups = player.bankrupt ? 0 : completeGroups(state, ctx, seat);
  const worth = player.bankrupt ? 0 : netWorth(state, ctx, seat);
  let xp = gameXp(input);

  // statistiche della mappa
  const m = (tally.maps[input.boardId] ??= emptyMapStats());
  m.games++;
  if (won) m.wins++;
  m.bestWorth = Math.max(m.bestWorth, worth);
  m.rentReceived += stats.rentReceived;
  m.groups += groups;
  m.built += stats.built;

  // missioni della settimana
  const week = weekId(input.now, input.offsetMinutes ?? 0);
  const missionInput: MissionGameInput = { won, groups, rentReceived: stats.rentReceived, built: stats.built, trades: stats.trades, bought: stats.bought, doubles: stats.doubles, worth };
  const before = c.weekly?.week === week ? c.weekly.done.length : 0;
  const { state: weekly, completed } = applyGameToWeek(c.weekly, week, missionInput);
  c.weekly = weekly;
  for (const mission of completed) xp += mission.xp;
  tally.missions += completed.length;
  if (weekly.week === week && before < missionsForWeek(week).length && weekly.done.length === missionsForWeek(week).length) tally.fullWeeks++;

  tally.xp += xp;
  const xpAfter = totalXp(c);
  const earned = earnedCosmetics(levelFor(xpAfter), totalOf(c, 'missions'), totalOf(c, 'fullWeeks'), Object.fromEntries(Object.entries(mapStats(c)).map(([b, s]) => [b, s.games])));
  const fresh = earned.filter((id) => !c.rewards.includes(id));
  c.rewards = [...c.rewards, ...fresh];
  const gain: CareerGain = { counted: true, xp, levelBefore: levelFor(xpBefore), levelAfter: levelFor(xpAfter), missions: completed.map((x) => x.id), rewards: fresh };
  c.last = { key, gain };
  return { career: c, gain };
}

// ---------- unione, lettura e copia ----------

function cloneCareer(c: Career): Career {
  return structuredClone(c);
}

function maxMap(a: MapStats, b: MapStats): MapStats {
  return {
    games: Math.max(a.games, b.games),
    wins: Math.max(a.wins, b.wins),
    bestWorth: Math.max(a.bestWorth, b.bestWorth),
    rentReceived: Math.max(a.rentReceived, b.rentReceived),
    groups: Math.max(a.groups, b.groups),
    built: Math.max(a.built, b.built),
  };
}

// Unisce due carriere (importazione di un profilo): per ogni dispositivo il massimo di ogni
// contatore, premi e partite registrate in unione, la settimana più recente. Idempotente.
export function mergeCareer(mine: Career | undefined, other: Career | undefined): Career | undefined {
  if (!mine) return other ? cloneCareer(other) : undefined;
  if (!other) return cloneCareer(mine);
  const sources: Record<string, SourceTally> = structuredClone(mine.sources);
  for (const [id, t] of Object.entries(other.sources)) {
    const o = sources[id];
    if (!o) {
      sources[id] = structuredClone(t);
      continue;
    }
    const maps: Record<string, MapStats> = { ...o.maps };
    for (const [b, m] of Object.entries(t.maps)) maps[b] = maps[b] ? maxMap(maps[b], m) : { ...m };
    sources[id] = { xp: Math.max(o.xp, t.xp), missions: Math.max(o.missions, t.missions), fullWeeks: Math.max(o.fullWeeks, t.fullWeeks), maps };
  }
  const weekly = mergeWeekly(mine.weekly, other.weekly);
  return {
    version: CAREER_VERSION,
    // il proprio dispositivo resta il proprio: mai scrivere nei contatori di un altro
    source: mine.source,
    sources,
    recorded: [...new Set([...mine.recorded, ...other.recorded])].slice(-MAX_RECORDED),
    ...(weekly ? { weekly } : {}),
    rewards: [...new Set([...mine.rewards, ...other.rewards])],
    ...(mine.last ? { last: structuredClone(mine.last) } : {}),
  };
}

const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : 0);

function parseMap(raw: unknown): MapStats {
  const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { games: num(m.games), wins: num(m.wins), bestWorth: num(m.bestWorth), rentReceived: num(m.rentReceived), groups: num(m.groups), built: num(m.built) };
}

// Legge una carriera da un file o dal browser scartando quello che non torna.
// undefined se non c'è (profili salvati prima della carriera).
export function parseCareer(raw: unknown): Career | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const sources: Record<string, SourceTally> = {};
  if (o.sources && typeof o.sources === 'object') {
    for (const [id, t] of Object.entries(o.sources as Record<string, unknown>)) {
      if (!t || typeof t !== 'object') continue;
      const x = t as Record<string, unknown>;
      const maps: Record<string, MapStats> = {};
      if (x.maps && typeof x.maps === 'object') for (const [b, m] of Object.entries(x.maps as Record<string, unknown>)) maps[String(b)] = parseMap(m);
      sources[String(id)] = { xp: num(x.xp), missions: num(x.missions), fullWeeks: num(x.fullWeeks), maps };
    }
  }
  const strings = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string'))] : []);
  let weekly: WeeklyState | undefined;
  const w = o.weekly as Record<string, unknown> | undefined;
  if (w && typeof w === 'object' && typeof w.week === 'string' && /^\d{4}-W\d{2}$/.test(w.week)) {
    const progress: Record<string, number> = {};
    if (w.progress && typeof w.progress === 'object') for (const [k, v] of Object.entries(w.progress as Record<string, unknown>)) progress[String(k)] = num(v);
    weekly = { week: w.week, progress, done: strings(w.done) };
  }
  return {
    version: CAREER_VERSION,
    source: typeof o.source === 'string' ? o.source : '',
    sources,
    recorded: strings(o.recorded).slice(-MAX_RECORDED),
    ...(weekly ? { weekly } : {}),
    rewards: strings(o.rewards),
    ...(parseLast(o.last) ?? {}),
  };
}

function parseLast(raw: unknown): { last: Career['last'] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as { key?: unknown; gain?: Record<string, unknown> };
  if (typeof o.key !== 'string' || !o.gain || typeof o.gain !== 'object') return null;
  const g = o.gain;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return {
    last: {
      key: o.key,
      gain: { counted: Boolean(g.counted), xp: num(g.xp), levelBefore: Math.max(1, num(g.levelBefore)), levelAfter: Math.max(1, num(g.levelAfter)), missions: list(g.missions), rewards: list(g.rewards) },
    },
  };
}
