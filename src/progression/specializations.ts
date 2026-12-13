// Specializzazioni della carriera (C9): tre percorsi estetici (costruttore, negoziatore,
// amministratore) con sei nodi ciascuno. Solo premi d'aspetto, nessun vantaggio in partita.
// XP, livelli, premi e missioni di career.ts restano come sono; qui ci sono contatori a parte.
//
// Idempotenza: ogni partita contribuisce una volta sola, con la sua chiave (careerGameKey). Le
// partite recenti stanno per chiave (unione = unione delle chiavi); quelle più vecchie, uscite
// dalla lista, finiscono nei totali "archiviati" del dispositivo (unione = massimo per dispositivo),
// come i contatori della carriera. Reimportare lo stesso profilo o rivedere un replay non dà nulla.
import type { PlayStyle } from './playStyle';
import { CYCLE2_DATA_VERSION, SPEC_PATHS, type SpecGame, type SpecMetric, type SpecNodeDef, type SpecNodeView, type SpecPath, type SpecProgress } from '../contracts/cycle2';
import { completeGroups, netWorth, type GameContext, type GameState, type PlayerStats } from '../engine';

export const MAX_SPEC_GAMES = 200;
const METRICS: SpecMetric[] = ['built', 'groups', 'hotels', 'trades', 'auctionsWon', 'fairTrades', 'noMortgageGames', 'cashFinish', 'wins', 'games'];

const node = (path: SpecPath, tier: number, metric: SpecMetric, target: number): SpecNodeDef => ({
  id: `spec-${path}-${tier}`,
  path,
  tier,
  metric,
  target,
  requires: tier > 1 ? [`spec-${path}-${tier - 1}`] : [],
  reward: `premio-${path}-${tier}`,
});

export const SPEC_NODES: readonly SpecNodeDef[] = [
  node('costruttore', 1, 'built', 10),
  node('costruttore', 2, 'groups', 3),
  node('costruttore', 3, 'built', 40),
  node('costruttore', 4, 'hotels', 3),
  node('costruttore', 5, 'groups', 15),
  node('costruttore', 6, 'hotels', 12),
  node('negoziatore', 1, 'trades', 1),
  node('negoziatore', 2, 'auctionsWon', 3),
  node('negoziatore', 3, 'trades', 6),
  node('negoziatore', 4, 'fairTrades', 4),
  node('negoziatore', 5, 'auctionsWon', 15),
  node('negoziatore', 6, 'trades', 25),
  node('amministratore', 1, 'games', 3),
  node('amministratore', 2, 'noMortgageGames', 2),
  node('amministratore', 3, 'cashFinish', 3),
  node('amministratore', 4, 'wins', 5),
  node('amministratore', 5, 'noMortgageGames', 10),
  node('amministratore', 6, 'wins', 15),
];

// Percorso suggerito dallo stile di gioco già calcolato (playStyle non viene ricalcolato qui).
export function suggestedPath(style: PlayStyle): SpecPath | null {
  switch (style.style) {
    case 'costruttore':
    case 'collezionista':
      return 'costruttore';
    case 'mercante':
      return 'negoziatore';
    case 'prudente':
      return 'amministratore';
    default:
      return null;
  }
}

export function emptySpecs(): SpecProgress {
  return { version: CYCLE2_DATA_VERSION, games: {}, archived: {}, source: '', rewards: [] };
}

export interface SpecGameInput {
  state: GameState;
  ctx: GameContext;
  seat: number;
  stats: PlayerStats;
  // aste vinte e scambi giudicati giusti dal banchiere (tradeVerdict) in questa partita: li conta chi
  // ha il registro (l'interfaccia, o countAuctionsWon qui sotto)
  auctionsWon?: number;
  fairTrades?: number;
}

// Contributo verificabile di una partita finita (vuoto se non è finita o se il posto è un computer).
export function specGameFrom(input: SpecGameInput): SpecGame {
  const { state, ctx, seat, stats } = input;
  const me = state.players[seat];
  if (!me || me.isBot || state.phase !== 'gameOver') return {};
  const won = state.winner === seat || (!!state.rules?.teams && state.winner !== null && state.players[state.winner]?.team === me.team);
  const alive = !me.bankrupt;
  const hotels = Object.values(state.ownership).filter((o) => o.owner === seat && o.houses === 5).length;
  const mortgaged = Object.values(state.ownership).some((o) => o.owner === seat && o.mortgaged);
  const worth = alive ? netWorth(state, ctx, seat) : 0;
  const g: SpecGame = {
    games: 1,
    built: stats.built,
    trades: stats.trades,
    groups: alive ? completeGroups(state, ctx, seat) : 0,
    hotels,
    wins: won ? 1 : 0,
    noMortgageGames: alive && !mortgaged ? 1 : 0,
    // "cassa sana": finire con almeno un terzo del patrimonio in contanti
    cashFinish: alive && worth > 0 && me.money * 3 >= worth ? 1 : 0,
    auctionsWon: Math.max(0, Math.floor(input.auctionsWon ?? 0)),
    fairTrades: Math.max(0, Math.floor(input.fairTrades ?? 0)),
  };
  for (const k of Object.keys(g) as SpecMetric[]) if (!g[k]) delete g[k];
  return g;
}

function add(into: SpecGame, g: SpecGame): void {
  for (const m of METRICS) if (g[m]) into[m] = (into[m] ?? 0) + g[m]!;
}

export function specTotals(p: SpecProgress): Record<SpecMetric, number> {
  const t = Object.fromEntries(METRICS.map((m) => [m, 0])) as Record<SpecMetric, number>;
  for (const g of Object.values(p.games)) add(t, g);
  for (const g of Object.values(p.archived)) add(t, g);
  return t;
}

function freshRewards(p: SpecProgress): string[] {
  const totals = specTotals(p);
  const done = new Set<string>();
  for (const n of SPEC_NODES) if (n.requires.every((r) => done.has(r)) && totals[n.metric] >= n.target) done.add(n.id);
  return SPEC_NODES.filter((n) => done.has(n.id)).map((n) => n.reward);
}

// Registra una partita (chiave = careerGameKey). Restituisce i premi nuovi. Stessa chiave = niente.
export function recordSpecGame(p: SpecProgress | undefined, key: string, g: SpecGame): { specs: SpecProgress; rewards: string[] } {
  const s = structuredClone(p ?? emptySpecs());
  if (!key || s.games[key] || !Object.keys(g).length) return { specs: s, rewards: [] };
  if (!s.source) s.source = `d${key}`;
  s.games[key] = { ...g };
  // le partite più vecchie passano nei totali del dispositivo
  const keys = Object.keys(s.games);
  if (keys.length > MAX_SPEC_GAMES) {
    const arch = (s.archived[s.source] ??= {});
    for (const k of keys.slice(0, keys.length - MAX_SPEC_GAMES)) {
      add(arch, s.games[k]);
      delete s.games[k];
    }
  }
  const earned = freshRewards(s).filter((r) => !s.rewards.includes(r));
  s.rewards = [...s.rewards, ...earned];
  return { specs: s, rewards: earned };
}

// Stato di ogni nodo per l'interfaccia.
export function specViews(p: SpecProgress | undefined): SpecNodeView[] {
  const totals = specTotals(p ?? emptySpecs());
  const done = new Set<string>();
  return SPEC_NODES.map((n) => {
    const unlocked = n.requires.every((r) => done.has(r));
    const value = totals[n.metric];
    const state: SpecNodeView['state'] = unlocked && value >= n.target ? 'done' : unlocked ? 'progress' : 'locked';
    if (state === 'done') done.add(n.id);
    return { id: n.id, path: n.path, tier: n.tier, state, value, target: n.target, requires: [...n.requires], reward: n.reward };
  });
}

function maxGame(a: SpecGame, b: SpecGame): SpecGame {
  const out: SpecGame = {};
  for (const m of METRICS) {
    const v = Math.max(a[m] ?? 0, b[m] ?? 0);
    if (v) out[m] = v;
  }
  return out;
}

// Unione idempotente fra profili: partite per chiave in unione, archivi per dispositivo al massimo,
// premi in unione. merge(a, merge(a, b)) = merge(a, b).
export function mergeSpecs(a: SpecProgress | undefined, b: SpecProgress | undefined): SpecProgress {
  const x = structuredClone(a ?? emptySpecs());
  if (!b) return x;
  for (const [k, g] of Object.entries(b.games)) if (!x.games[k]) x.games[k] = { ...g };
  for (const [d, g] of Object.entries(b.archived)) x.archived[d] = x.archived[d] ? maxGame(x.archived[d], g) : { ...g };
  // una partita già archiviata altrove non deve contare due volte: resta solo nell'archivio se
  // la lista per chiave supera il limite (l'ordine di inserimento decide)
  const keys = Object.keys(x.games);
  if (keys.length > MAX_SPEC_GAMES) {
    const arch = (x.archived[x.source || 'importato'] ??= {});
    for (const k of keys.slice(0, keys.length - MAX_SPEC_GAMES)) {
      add(arch, x.games[k]);
      delete x.games[k];
    }
  }
  x.rewards = [...new Set([...x.rewards, ...b.rewards, ...freshRewards(x)])];
  return x;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

function parseGame(raw: unknown): SpecGame {
  const out: SpecGame = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const m of METRICS) {
    const v = num((raw as Record<string, unknown>)[m]);
    if (v) out[m] = v;
  }
  return out;
}

export function parseSpecs(raw: unknown): SpecProgress {
  const out = emptySpecs();
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  if (typeof o.version === 'number' && o.version > CYCLE2_DATA_VERSION) return out;
  if (o.games && typeof o.games === 'object') for (const [k, g] of Object.entries(o.games as Record<string, unknown>).slice(-MAX_SPEC_GAMES)) out.games[k] = parseGame(g);
  if (o.archived && typeof o.archived === 'object') for (const [k, g] of Object.entries(o.archived as Record<string, unknown>)) out.archived[k] = parseGame(g);
  out.source = typeof o.source === 'string' ? o.source : '';
  const known = new Set(SPEC_NODES.map((n) => n.reward));
  out.rewards = Array.isArray(o.rewards) ? [...new Set(o.rewards.filter((r): r is string => typeof r === 'string' && known.has(r)))] : [];
  return out;
}

export { SPEC_PATHS };
