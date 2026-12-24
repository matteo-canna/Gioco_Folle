import { GAME_PACE_SCALE } from '../contracts/cycle3';
// Preferenze ricordate nel browser. Se l'archiviazione non funziona (navigazione privata,
// spazio pieno) si gioca lo stesso: le funzioni non lanciano mai errori.
import type { SkyMode } from './three/city';
import type { MsgKey } from '../i18n';
import { sortLeaderboard, type LeaderEntry } from './summary';
import { ACHIEVEMENTS, emptyProfile, MAX_HISTORY, unlockedTitles, type MatchHistoryEntry, type Profile } from './achievements';
import { parseSpecs } from '../progression/specializations';
import { parseCareer } from '../progression/career';
import { parseStyle } from '../progression/playStyle';
import { parseHeadToHead } from '../progression/headToHead';
import { isProtected, readText, safeRemove, safeWrite } from '../progression/safeStore';

// Le chiavi tengono il prefisso del vecchio nome ("sdrogopoli-"): cambiarle farebbe perdere
// partite e preferenze già salvate.
export const KEYS = {
  lakeUltra:'sdrogopoli-lago-ultra',
  finish: 'sdrogopoli-cornice',
  rewards: 'sdrogopoli-ricompense',
  climate: 'sdrogopoli-meteo',
  compact: 'sdrogopoli-compatto',
  save: 'sdrogopoli-partita',
  view: 'sdrogopoli-vista',
  looks: 'sdrogopoli-aspetto',
  tutorial: 'sdrogopoli-tutorial',
  leaderboard: 'sdrogopoli-classifica',
  sky: 'sdrogopoli-cielo',
  speed: 'sdrogopoli-velocita',
  slots: 'sdrogopoli-salvataggi',
  onlineName: 'sdrogopoli-nome-online',
  settings: 'sdrogopoli-impostazioni',
  profile: 'sdrogopoli-profilo',
  preset: 'sdrogopoli-tipo-partita',
  daily: 'sdrogopoli-partita-del-giorno',
  board: 'sdrogopoli-tabellone',
  // profili degli amici che giocano sullo stesso dispositivo, e il nome di chi ne è il padrone
  friends: 'sdrogopoli-profili-amici',
  owner: 'sdrogopoli-proprietario',
} as const;

// Le chiavi importanti (profilo, amici, partita, campionato, regole salvate, campagna...) passano
// da safeStore: copia precedente in "<chiave>~prec", niente testo rotto al posto di quello buono,
// lettura della copia precedente se la principale è rovinata. Le altre chiavi come sempre.
export function readPref(key: string): string | null {
  try {
    return isProtected(key) ? readText(localStorage, key) : localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    if (isProtected(key)) safeWrite(localStorage, key, value);
    else localStorage.setItem(key, value);
  } catch {
    /* ignora */
  }
}

export function removePref(key: string): void {
  try {
    if (isProtected(key)) safeRemove(localStorage, key);
    else localStorage.removeItem(key);
  } catch {
    /* ignora */
  }
}

// velocità di gioco: moltiplica animazioni e pause del computer
export const SPEEDS = [
  { id: 'lenta', icon: 'lenta', label: 'Lenta', factor: 0.6 * GAME_PACE_SCALE },
  { id: 'normale', icon: 'normale', label: 'Normale', factor: GAME_PACE_SCALE },
  { id: 'veloce', icon: 'veloce', label: 'Veloce', factor: 2 * GAME_PACE_SCALE },
  { id: 'istantanea', icon: 'istantanea', label: 'Istantanea', factor: Infinity },
] as const;
export type Speed = (typeof SPEEDS)[number];

export function loadSpeed(): Speed {
  return SPEEDS.find((v) => v.id === readPref(KEYS.speed)) ?? SPEEDS[1];
}

export const SKY_LABELS: Record<SkyMode, [string, MsgKey]> = {
  cycle: ['cycle', 'sky.cycle'],
  day: ['day', 'sky.day'],
  night: ['night', 'sky.night'],
};

export function loadSky(): SkyMode {
  return (['cycle', 'day', 'night'] as const).find((m) => m === readPref(KEYS.sky)) ?? 'cycle';
}

export function loadLeaderboard(): LeaderEntry[] {
  try {
    const raw = JSON.parse(readPref(KEYS.leaderboard) ?? '[]');
    return Array.isArray(raw) ? sortLeaderboard(raw.filter((e) => e && typeof e.name === 'string')) : [];
  } catch {
    return [];
  }
}

export function saveLeaderboard(entries: LeaderEntry[]): void {
  writePref(KEYS.leaderboard, JSON.stringify(entries));
}

// Consigli del tutorial: interruttore generale e consigli già letti.
export interface TutorialPrefs {
  on: boolean;
  seen: Set<string>;
}

export function loadTutorial(): TutorialPrefs {
  try {
    const raw = JSON.parse(readPref(KEYS.tutorial) ?? '{}');
    return { on: raw.on !== false, seen: new Set(Array.isArray(raw.seen) ? raw.seen : []) };
  } catch {
    return { on: true, seen: new Set() };
  }
}

export function saveTutorial(t: TutorialPrefs): void {
  writePref(KEYS.tutorial, JSON.stringify({ on: t.on, seen: [...t.seen] }));
}

// ---------- traguardi e profilo ----------

export interface Progress {
  profile: Profile;
  // id dei traguardi raggiunti, nell'ordine in cui sono arrivati
  unlocked: string[];
  // titolo scelto da mettere accanto al proprio nome ('' = nessuno)
  title: string;
}

export function emptyProgress(): Progress {
  return { profile: emptyProfile(), unlocked: [], title: '' };
}

// Legge i traguardi scartando quello che non si riconosce (file vecchi o modificati a mano).
export function parseProgress(raw: string | null): Progress {
  const base = emptyProgress();
  try {
    const o = JSON.parse(raw ?? '{}') ?? {};
    const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
    const unlocked = Array.isArray(o.unlocked) ? [...new Set(o.unlocked.filter((x: unknown) => typeof x === 'string' && ids.has(x)))] : [];
    const p = o.profile ?? {};
    const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : 0);
    const profile: Profile = {
      games: num(p.games),
      wins: num(p.wins),
      bestWorth: num(p.bestWorth),
      rentReceived: num(p.rentReceived),
      built: num(p.built),
      trades: num(p.trades),
      cleanGames: num(p.cleanGames),
      winsByPreset: Object.fromEntries(Object.entries(p.winsByPreset ?? {}).map(([k, v]) => [String(k), num(v)])),
      onlineWins: num(p.onlineWins),
    };
    const history: MatchHistoryEntry[] = Array.isArray(p.history)
      ? p.history
          .filter((h: unknown): h is Record<string, unknown> => !!h && typeof h === 'object')
          .map((h: Record<string, unknown>) => ({
            date: typeof h.date === 'string' ? h.date.slice(0, 10) : '',
            board: typeof h.board === 'string' ? h.board : 'citta',
            won: Boolean(h.won),
            place: Math.max(1, num(h.place) || 1),
            players: Math.max(2, num(h.players) || 2),
            rounds: num(h.rounds),
            worth: num(h.worth),
          }))
          .slice(0, MAX_HISTORY)
      : [];
    if (history.length) profile.history = history;
    // carriera (assente nei profili salvati prima del 12 dic 2026)
    if(p.specs)profile.specs=parseSpecs(p.specs);
    const career = parseCareer(p.career);
    if (career) profile.career = career;
    const style = parseStyle(p.style);
    if (style) profile.style = style;
    const headToHead = parseHeadToHead(p.headToHead);
    if (headToHead) profile.headToHead = headToHead;
    const titles = unlockedTitles(unlocked as string[]);
    return { profile, unlocked: unlocked as string[], title: titles.includes(o.title) ? o.title : base.title };
  } catch {
    return base;
  }
}

export function loadProgress(): Progress {
  return parseProgress(readPref(KEYS.profile));
}

export function saveProgress(p: Progress): void {
  writePref(KEYS.profile, JSON.stringify(p));
}

// ---------- profili per ogni amico sullo stesso dispositivo ----------
// Il profilo di sempre (KEYS.profile) è di chi possiede il dispositivo: il suo nome si ricorda
// alla prima partita finita (il primo posto giocato da una persona). Gli amici che giocano sullo
// stesso telefono hanno ognuno il suo profilo, riconosciuto dal nome scritto nella schermata iniziale.

// Quanti amici al massimo (si tengono quelli che hanno giocato più di recente).
export const MAX_FRIENDS = 12;

export interface FriendProfile {
  // il nome come l'ha scritto l'ultima volta
  name: string;
  // ultima partita (ISO), per tenere i più recenti
  last: string;
  progress: Progress;
}

// Due nomi sono la stessa persona se coincidono senza maiuscole e spazi in più.
export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function ownerName(): string | null {
  const n = readPref(KEYS.owner);
  return n && n.trim() ? n.trim() : null;
}

export function setOwnerName(name: string): void {
  writePref(KEYS.owner, name.trim());
}

export function isOwner(name: string): boolean {
  const owner = ownerName();
  return owner === null || nameKey(owner) === nameKey(name);
}

export function parseFriends(raw: string | null): Record<string, FriendProfile> {
  try {
    const o = JSON.parse(raw ?? '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const out: Record<string, FriendProfile> = {};
    for (const v of Object.values(o as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const f = v as Record<string, unknown>;
      if (typeof f.name !== 'string' || !f.name.trim()) continue;
      const key = nameKey(f.name);
      out[key] = { name: f.name.trim().slice(0, 40), last: typeof f.last === 'string' ? f.last : '', progress: parseProgress(JSON.stringify(f.progress ?? {})) };
    }
    return out;
  } catch {
    return {};
  }
}

export function loadFriends(): Record<string, FriendProfile> {
  return parseFriends(readPref(KEYS.friends));
}

function saveFriends(f: Record<string, FriendProfile>): void {
  const kept = Object.values(f)
    .sort((a, b) => b.last.localeCompare(a.last))
    .slice(0, MAX_FRIENDS);
  writePref(KEYS.friends, JSON.stringify(Object.fromEntries(kept.map((x) => [nameKey(x.name), x]))));
}

// Il profilo di chi si chiama così: quello di sempre per il padrone, altrimenti quello dell'amico.
// Chi ha un account su questo dispositivo (ma non è quello in uso) ritrova i traguardi nel suo
// account (src/progression/accounts.ts: elenco in "sdrogopoli-account", dati degli account non in uso in
// "sdrogopoli-account-dati:<id>"). Scritto qui in breve per non caricare accounts.ts all'avvio.
function otherAccount(name: string): string | null {
  try {
    const r = JSON.parse(localStorage.getItem('sdrogopoli-account') ?? 'null') as { active?: string; accounts?: { id: string; name: string }[] } | null;
    const a = r?.accounts?.find((x) => typeof x?.name === 'string' && nameKey(x.name) === nameKey(name));
    return a && a.id !== r!.active ? a.id : null;
  } catch {
    return null;
  }
}

function accountBundle(id: string): { version?: number; data: Record<string, string> } {
  try {
    const b = JSON.parse(localStorage.getItem('sdrogopoli-account-dati:' + id) ?? 'null');
    if (b && b.data && typeof b.data === 'object') return b;
  } catch {
    /* pacchetto rovinato */
  }
  return { version: 1, data: {} };
}

export function loadProgressFor(name: string): Progress {
  if (isOwner(name)) return loadProgress();
  const id = otherAccount(name);
  if (id) {
    try {
      return parseProgress(accountBundle(id).data[KEYS.profile] ?? null);
    } catch {
      return emptyProgress();
    }
  }
  return loadFriends()[nameKey(name)]?.progress ?? emptyProgress();
}

export function saveProgressFor(name: string, p: Progress, now = new Date()): void {
  if (isOwner(name)) return saveProgress(p);
  const id = otherAccount(name);
  if (id) {
    try {
      const b = accountBundle(id);
      b.data[KEYS.profile] = JSON.stringify(p);
      localStorage.setItem('sdrogopoli-account-dati:' + id, JSON.stringify(b));
      return;
    } catch {
      /* si salva tra gli amici */
    }
  }
  const friends = loadFriends();
  friends[nameKey(name)] = { name: name.trim(), last: now.toISOString(), progress: p };
  saveFriends(friends);
}

// Tipo di partita scelto l'ultima volta (serve ai traguardi).
export function loadPreset(): string {
  return readPref(KEYS.preset) ?? 'classica';
}

export function savePreset(id: string): void {
  writePref(KEYS.preset, id);
}
