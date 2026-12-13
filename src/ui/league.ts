// Campionato tra amici: più partite fatte sullo stesso dispositivo formano una stagione, con punti
// in base alla posizione tra le persone e una coppa per chi chiude la stagione in testa.
// Le funzioni che calcolano non usano il DOM, così si provano con i test.
import type { GameContext, GameState } from '../engine';
import { t } from '../i18n';
import { toolIcon } from './mapTools';
import { readPref, writePref } from './prefs';
import { standings } from './summary';
import { escapeHtml as esc } from './view';

export const LEAGUE_KEY = 'sdrogopoli-campionato';
// partite in una stagione
export const LEAGUE_GAMES = 8;
// punti per posizione tra le persone (dal quinto in poi niente)
export const LEAGUE_POINTS = [5, 3, 2, 1] as const;

export interface LeagueRow {
  name: string;
  points: number;
  games: number;
  wins: number;
}

export interface League {
  season: number;
  played: number;
  // per nome in minuscolo
  rows: Record<string, LeagueRow>;
  cups: Record<string, { name: string; cups: number }>;
  lastChampion?: { name: string; season: number };
}

export function emptyLeague(): League {
  return { season: 1, played: 0, rows: {}, cups: {} };
}

const keyOf = (name: string) => name.trim().toLowerCase();

const count = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

// Legge il campionato salvato scartando i valori strani.
export function parseLeague(raw: string | null): League {
  try {
    const o = JSON.parse(raw ?? 'null');
    if (!o || typeof o !== 'object') return emptyLeague();
    const rows: Record<string, LeagueRow> = {};
    for (const r of Object.values(o.rows ?? {}) as LeagueRow[]) {
      if (!r || typeof r.name !== 'string' || !r.name.trim()) continue;
      rows[keyOf(r.name)] = { name: r.name.trim().slice(0, 16), points: count(r.points), games: count(r.games), wins: count(r.wins) };
    }
    const cups: League['cups'] = {};
    for (const c of Object.values(o.cups ?? {}) as { name: string; cups: number }[]) {
      if (!c || typeof c.name !== 'string' || !c.name.trim()) continue;
      cups[keyOf(c.name)] = { name: c.name.trim().slice(0, 16), cups: count(c.cups) };
    }
    const last = o.lastChampion && typeof o.lastChampion.name === 'string' ? { name: o.lastChampion.name, season: count(o.lastChampion.season) } : undefined;
    return { season: Math.max(1, count(o.season)), played: Math.min(LEAGUE_GAMES, count(o.played)), rows, cups, ...(last ? { lastChampion: last } : {}) };
  } catch {
    return emptyLeague();
  }
}

export function loadLeague(): League {
  return parseLeague(readPref(LEAGUE_KEY));
}

export function saveLeague(l: League): void {
  writePref(LEAGUE_KEY, JSON.stringify(l));
}

// Classifica della stagione: punti, poi vittorie, poi meno partite giocate, poi nome.
export function leagueTable(l: League): LeagueRow[] {
  return Object.values(l.rows).sort((a, b) => b.points - a.points || b.wins - a.wins || a.games - b.games || a.name.localeCompare(b.name));
}

// Chiude la stagione: la coppa va a chi è in testa e si riparte da zero.
export function closeSeason(l: League): { league: League; champion: string | null } {
  const top = leagueTable(l)[0];
  if (!top || l.played === 0) return { league: l, champion: null };
  const cups = { ...l.cups };
  const k = keyOf(top.name);
  cups[k] = { name: top.name, cups: (cups[k]?.cups ?? 0) + 1 };
  return { league: { season: l.season + 1, played: 0, rows: {}, cups, lastChampion: { name: top.name, season: l.season } }, champion: top.name };
}

export interface LeagueResult {
  league: League;
  // punti dati in questa partita, nell'ordine d'arrivo
  awarded: { name: string; points: number }[];
  // chi ha vinto la stagione, se questa era l'ultima partita
  champion: string | null;
  // stagione a cui appartiene la partita
  season: number;
}

// Aggiunge una partita finita: contano solo le partite con almeno due persone.
export function recordLeagueGame(l: League, state: GameState, ctx: GameContext): LeagueResult | null {
  const order = standings(state, ctx).filter((id) => !state.players[id].isBot);
  if (order.length < 2) return null;
  const rows = { ...l.rows };
  const awarded = order.map((id, pos) => {
    const name = state.players[id].name.trim();
    const k = keyOf(name);
    const points = LEAGUE_POINTS[pos] ?? 0;
    const old = rows[k] ?? { name, points: 0, games: 0, wins: 0 };
    rows[k] = { name: old.name, points: old.points + points, games: old.games + 1, wins: old.wins + (pos === 0 ? 1 : 0) };
    return { name, points };
  });
  const next: League = { ...l, rows, played: l.played + 1 };
  if (next.played < LEAGUE_GAMES) return { league: next, awarded, champion: null, season: l.season };
  const closed = closeSeason(next);
  return { league: closed.league, awarded, champion: closed.champion, season: l.season };
}

// Riquadro del campionato nella schermata iniziale.
export function renderLeague(l: League = loadLeague()): string {
  const table = leagueTable(l);
  const cups = Object.values(l.cups).filter((c) => c.cups > 0).sort((a, b) => b.cups - a.cups || a.name.localeCompare(b.name));
  const rows = table
    .map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td><strong>${r.points}</strong></td><td>${r.wins}</td><td>${r.games}</td></tr>`)
    .join('');
  return `<details class="leaderboard league" ${table.length ? 'open' : ''}>
    <summary>${toolIcon('trophy')} ${t('league.title')}</summary>
    <p class="hint">${t('league.season', { n: l.season, played: l.played, total: LEAGUE_GAMES })} · ${t('league.rules', { points: LEAGUE_POINTS.join('/') })}</p>
    ${l.lastChampion ? `<p class="league-champion">${toolIcon('trophy')} ${t('league.champion', { name: esc(l.lastChampion.name), n: l.lastChampion.season })}</p>` : ''}
    ${
      table.length
        ? `<table><thead><tr><th>#</th><th>${t('leader.name')}</th><th>${t('league.points')}</th><th>${t('leader.wins')}</th><th>${t('leader.games')}</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<p class="hint">${t('league.empty')}</p>`
    }
    ${cups.length ? `<p class="league-cups">${t('league.cups')}: ${cups.map((c) => `${esc(c.name)} ${toolIcon('trophy').repeat(Math.min(c.cups, 5))}${c.cups > 5 ? `×${c.cups}` : ''}`).join(' · ')}</p>` : ''}
    ${l.played ? `<button type="button" class="link" data-league-close>${t('league.close')}</button>` : ''}
  </details>`;
}

// Riga per il riepilogo di fine partita.
export function leagueSummaryHtml(r: LeagueResult): string {
  const pts = r.awarded.filter((a) => a.points > 0).map((a) => `${esc(a.name)} +${a.points}`).join(' · ');
  return `<p class="league-result">${toolIcon('trophy')} ${t('league.result', { n: r.season })} ${pts}${r.champion ? `<br><strong>${toolIcon('trophy')} ${t('league.champion', { name: esc(r.champion), n: r.season })}</strong>` : ''}</p>`;
}
