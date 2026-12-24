// Statistiche "Testa a testa" tra amici (C1):
// partite finite insieme, vittorie, affitti pagati l'uno all'altro (da oggi in poi, senza inventare
// dati per il passato), scambi conclusi e serie di vittorie in corso.
// Tutto puro: salvato dentro Profile (sdrogopoli-profilo), così segue automaticamente account
// e trasferimento/importazione del profilo.
import { sameTeam, type Action, type GameState } from '../engine';

export const MAX_HEAD_TO_HEAD = 24;

export interface HeadToHeadEntry {
  // nome come scritto l'ultima volta
  name: string;
  games: number;
  wins: number;
  losses: number;
  rentPaid: number;
  rentReceived: number;
  trades: number;
  // > 0: vittorie consecutive nostre contro l'amico; < 0: sue contro di noi; 0: nessuna
  streak: number;
  lastDate: string;
}

export type HeadToHeadMap = Record<string, HeadToHeadEntry>;

export interface PairwiseTracker {
  // chiave "pagante:proprietario" → affitto totale pagato in questa partita
  rent: Record<string, number>;
  // chiave "minId:maxId" → numero di scambi accettati tra i due in questa partita
  trades: Record<string, number>;
}

export function normalizeOpponentKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export function createPairwiseTracker(): PairwiseTracker {
  return { rent: {}, trades: {} };
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

// Aggiorna i contatori diretti di coppia da una singola mossa (funziona sia in locale sia online,
// senza aggiungere campi a GameState e lasciando identiche le impronte).
export function recordMovePairwise(tracker: PairwiseTracker, prev: GameState, next: GameState, action: Action | null): void {
  if (!action) return;
  if (action.type === 'acceptTrade' && prev.trade) {
    const k = pairKey(prev.trade.from, prev.trade.to);
    tracker.trades[k] = (tracker.trades[k] ?? 0) + 1;
  }
  const prevStats = prev.stats ?? [];
  const nextStats = next.stats ?? [];
  const receivers: { id: number; delta: number }[] = [];
  for (let i = 0; i < next.players.length; i++) {
    const d = (nextStats[i]?.rentReceived ?? 0) - (prevStats[i]?.rentReceived ?? 0);
    if (d > 0) receivers.push({ id: i, delta: d });
  }
  if (!receivers.length) return;
  for (let p = 0; p < next.players.length; p++) {
    const paid = (nextStats[p]?.rentPaid ?? 0) - (prevStats[p]?.rentPaid ?? 0);
    if (paid <= 0) continue;
    for (const r of receivers) {
      if (r.id === p) continue;
      const amount = receivers.length === 1 ? paid : Math.min(paid, r.delta);
      const rk = `${p}:${r.id}`;
      tracker.rent[rk] = (tracker.rent[rk] ?? 0) + amount;
    }
  }
}

// Ricava i contatori di coppia da una serie di stati e azioni (per replay o test).
export function extractPairwiseFromFrames(frames: readonly GameState[], actions: readonly Action[]): PairwiseTracker {
  const tracker = createPairwiseTracker();
  const count = Math.min(frames.length - 1, actions.length);
  for (let i = 0; i < count; i++) {
    recordMovePairwise(tracker, frames[i], frames[i + 1], actions[i]);
  }
  return tracker;
}

// Aggiorna la tabella "Testa a testa" di `mySeat` a fine partita.
// Partite non concluse (abbandonate) o con giocatori tolti a mano non contano.
export function recordHeadToHead(
  current: HeadToHeadMap | undefined,
  state: GameState,
  mySeat: number,
  pairwise?: PairwiseTracker,
  now = new Date(),
): HeadToHeadMap | undefined {
  if (state.phase !== 'gameOver' || state.players.some((p) => p.left)) return current;
  const me = state.players[mySeat];
  if (!me || me.isBot) return current;
  const myKey = normalizeOpponentKey(me.name);
  const date = now.toISOString().slice(0, 10);
  const out: HeadToHeadMap = current ? structuredClone(current) : {};
  let touched = false;

  for (const other of state.players) {
    if (other.id === mySeat || other.isBot) continue;
    const key = normalizeOpponentKey(other.name);
    if (!key || key === myKey) continue;
    touched = true;
    const prev = Object.hasOwn(out, key) ? out[key] : {
      name: other.name.trim().slice(0, 40),
      games: 0,
      wins: 0,
      losses: 0,
      rentPaid: 0,
      rentReceived: 0,
      trades: 0,
      streak: 0,
      lastDate: date,
    };
    // a squadre vince tutta la squadra; un compagno non è un avversario, quindi non cambia
    // vittorie, sconfitte e serie: conta solo la partita giocata insieme
    const mates = sameTeam(state, mySeat, other.id);
    const wonBy = (seat: number) => state.winner !== null && (state.winner === seat || sameTeam(state, state.winner, seat));
    const iWon = !mates && wonBy(mySeat);
    const otherWon = !mates && wonBy(other.id);
    const nextStreak = mates ? prev.streak : iWon ? (prev.streak > 0 ? prev.streak + 1 : 1) : otherWon ? (prev.streak < 0 ? prev.streak - 1 : -1) : 0;
    out[key] = {
      name: other.name.trim().slice(0, 40) || prev.name,
      games: prev.games + 1,
      wins: prev.wins + (iWon ? 1 : 0),
      losses: prev.losses + (otherWon ? 1 : 0),
      rentPaid: prev.rentPaid + (pairwise?.rent[`${mySeat}:${other.id}`] ?? 0),
      rentReceived: prev.rentReceived + (pairwise?.rent[`${other.id}:${mySeat}`] ?? 0),
      trades: prev.trades + (pairwise?.trades[pairKey(mySeat, other.id)] ?? 0),
      streak: nextStreak,
      lastDate: date,
    };
  }
  if (!touched) return current;
  return trimHeadToHead(out);
}

function trimHeadToHead(map: HeadToHeadMap): HeadToHeadMap {
  const entries = Object.entries(map)
    .sort(([, a], [, b]) => b.games - a.games || b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name))
    .slice(0, MAX_HEAD_TO_HEAD);
  return Object.fromEntries(entries);
}

const nonNegInt = (v: unknown): number => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.floor(Number(v)) : 0);
const signedInt = (v: unknown): number => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);

// Legge e ripulisce la mappa dal salvataggio (accorpando eventuali chiavi con maiuscole diverse).
export function parseHeadToHead(raw: unknown): HeadToHeadMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: HeadToHeadMap = {};
  for (const [rawKey, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') continue;
    const e = val as Record<string, unknown>;
    const displayName = typeof e.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 40) : rawKey.trim().slice(0, 40);
    const key = normalizeOpponentKey(displayName);
    if (!key) continue;
    const entry: HeadToHeadEntry = {
      name: displayName,
      games: nonNegInt(e.games),
      wins: nonNegInt(e.wins),
      losses: nonNegInt(e.losses),
      rentPaid: nonNegInt(e.rentPaid),
      rentReceived: nonNegInt(e.rentReceived),
      trades: nonNegInt(e.trades),
      streak: signedInt(e.streak),
      lastDate: typeof e.lastDate === 'string' ? e.lastDate.slice(0, 10) : '',
    };
    if (!entry.games) continue;
    out[key] = Object.hasOwn(out, key) ? combineEntries(out[key], entry) : entry;
  }
  return Object.keys(out).length ? trimHeadToHead(out) : undefined;
}

function combineEntries(a: HeadToHeadEntry, b: HeadToHeadEntry): HeadToHeadEntry {
  const bNewer = b.lastDate > a.lastDate;
  return {
    name: bNewer ? b.name : a.name,
    games: a.games + b.games,
    wins: a.wins + b.wins,
    losses: a.losses + b.losses,
    rentPaid: a.rentPaid + b.rentPaid,
    rentReceived: a.rentReceived + b.rentReceived,
    trades: a.trades + b.trades,
    streak: bNewer ? b.streak : a.streak,
    lastDate: bNewer ? b.lastDate : a.lastDate,
  };
}

// Unisce due mappe testa a testa (importazione o trasferimento del profilo).
export function mergeHeadToHead(a: HeadToHeadMap | undefined, b: HeadToHeadMap | undefined): HeadToHeadMap | undefined {
  if (!a && !b) return undefined;
  const out: HeadToHeadMap = {};
  for (const src of [a, b]) {
    if (!src) continue;
    for (const [rawKey, entry] of Object.entries(src)) {
      const key = normalizeOpponentKey(entry.name || rawKey);
      if (!key || !entry.games) continue;
      out[key] = Object.hasOwn(out, key) ? combineEntries(out[key], entry) : { ...entry };
    }
  }
  return Object.keys(out).length ? trimHeadToHead(out) : undefined;
}
