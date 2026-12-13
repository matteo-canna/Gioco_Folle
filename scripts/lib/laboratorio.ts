// Laboratorio di simulazione (C16) e confronto dei computer con e senza piani (C6).
// Partite tra computer con semi fissi su Lago, Passo Alpino e Isola dei Venti, 2-4 giocatori,
// livelli e caratteri a rotazione e posti ruotati: ogni configurazione siede in ogni posto.
// Dopo ogni mossa si controllano le invarianti (src/analysis/invariants.ts); una mossa rifiutata
// dal motore o un'invariante violata diventano un'anomalia con seme e sequenza minima di mosse.
import { boardChoice, cards } from '../../src/data';
import { actingPlayer, applyAction, BOT_STYLES, chooseBotAction, createGame, RuleError, type Action, type BotLevel, type BotProfile, type GameContext, type GameRules, type GameState } from '../../src/engine';
import { checkBeats, checkInvariants, checkPrivateView, invariantBase, transferIsConserved } from '../../src/analysis/invariants';
import '../../src/engine/cityRules'; // regole della campagna (nel gioco: ensureCityRules)

export const LAB_CITIES = ['lago', 'alpi', 'venti'] as const;
export const LAB_PLAYERS = [2, 3, 4] as const;
export const LAB_LEVELS: BotLevel[] = ['facile', 'normale', 'difficile'];
// tetto di giri: oltre, la partita conta come "obiettivo irraggiungibile" (nessun vincitore)
export const LAB_MAX_ROUNDS = 150;
export const LAB_MAX_ACTIONS = 40_000;

export interface Anomaly {
  seed: number;
  city: string;
  players: number;
  kind: 'mossa-rifiutata' | 'invariante' | 'pagamento' | 'blocco' | 'battute' | 'vista-privata';
  detail: string;
  // mosse dall'inizio fino a quella che ha causato il problema (riproducibile con lo stesso seme)
  step: number;
  last: Action[];
}

export interface GameResult {
  seed: number;
  city: string;
  players: number;
  profiles: BotProfile[];
  winner: number | null;
  rounds: number;
  finished: boolean;
  trades: number;
  auctions: number;
  bankruptcies: number;
  bankruptSeats: number[];
  actions: number;
  // azioni diverse usate (varietà)
  kinds: number;
  contributions: number;
  chains: number;
  ms: number;
}

export interface LabConfig {
  seeds: number;
  firstSeed?: number;
  cities?: readonly string[];
  players?: readonly number[];
  rules?: Partial<GameRules>;
  // profili per posto: di base livelli e caratteri a rotazione dal seme
  profilesFor?: (seed: number, players: number) => BotProfile[];
  // ciclo 3: controlla anche battute (describeStep) e vista privata di chi muove a ogni mossa (più lento)
  deep?: boolean;
}

export function rotatingProfiles(seed: number, players: number): BotProfile[] {
  // la rotazione sposta ogni configurazione di un posto a ogni seme: tutte siedono ovunque
  return Array.from({ length: players }, (_, i) => {
    const k = seed + i;
    return { level: LAB_LEVELS[k % LAB_LEVELS.length], style: BOT_STYLES[Math.floor(k / LAB_LEVELS.length) % BOT_STYLES.length].id };
  });
}

export function playLabGame(seed: number, city: string, players: number, rules: Partial<GameRules>, profiles: BotProfile[], anomalies: Anomaly[], deep = false): GameResult {
  const ctx: GameContext = { board: boardChoice(city).data, cards };
  const t0 = performance.now();
  let s: GameState = createGame(profiles.map((bot, i) => ({ name: `C${i + 1}`, isBot: true, bot })), ctx, { maxRounds: null, ...rules }, seed);
  const base = invariantBase(s, ctx);
  const history: Action[] = [];
  const kinds = new Set<string>();
  let trades = 0;
  let auctions = 0;
  let contributions = 0;
  let chains = 0;
  const report = (kind: Anomaly['kind'], detail: string) => {
    if (anomalies.filter((a) => a.seed === seed && a.city === city && a.players === players).length < 3) anomalies.push({ seed, city, players, kind, detail, step: history.length, last: history.slice(-6) });
  };
  while (s.phase !== 'gameOver' && s.round <= LAB_MAX_ROUNDS && history.length < LAB_MAX_ACTIONS) {
    const action = chooseBotAction(s, ctx);
    let next: GameState;
    try {
      next = applyAction(s, action, ctx);
    } catch (e) {
      report('mossa-rifiutata', `${action.type}: ${e instanceof RuleError ? e.key : String(e)}`);
      // per andare avanti: chiudere il turno se si può, altrimenti la partita si ferma
      try {
        next = applyAction(s, s.trade ? { type: 'rejectTrade' } : { type: 'endTurn' }, ctx);
      } catch {
        report('blocco', `nessuna mossa valida dopo ${action.type}`);
        break;
      }
    }
    history.push(action);
    kinds.add(action.type);
    if (action.type === 'acceptTrade') trades++;
    if (s.phase !== 'auction' && next.phase === 'auction') auctions++;
    if (action.type === 'contributeProject') contributions++;
    if (action.type === 'chooseChain') chains++;
    if (!transferIsConserved(s, next, action, ctx)) report('pagamento', `scambio che cambia i soldi in gioco al passo ${history.length}`);
    const bad = checkInvariants(next, ctx, base);
    if (bad.length) report('invariante', bad.slice(0, 2).join('; '));
    if (deep) {
      const beats = checkBeats(s, next, action, ctx, history.length);
      if (beats.length) report('battute', beats.slice(0, 2).join('; '));
      const priv = checkPrivateView(next, ctx, actingPlayer(next));
      if (priv.length) report('vista-privata', priv.slice(0, 2).join('; '));
    }
    s = next;
  }
  if (history.length >= LAB_MAX_ACTIONS) report('blocco', `oltre ${LAB_MAX_ACTIONS} mosse`);
  return {
    seed,
    city,
    players,
    profiles,
    winner: s.phase === 'gameOver' ? s.winner : null,
    rounds: s.round,
    finished: s.phase === 'gameOver',
    trades,
    auctions,
    bankruptcies: s.players.filter((p) => p.bankrupt).length,
    bankruptSeats: s.players.filter((p) => p.bankrupt).map((p) => p.id),
    actions: history.length,
    kinds: kinds.size,
    contributions,
    chains,
    ms: performance.now() - t0,
  };
}

export interface LabRun {
  games: GameResult[];
  anomalies: Anomaly[];
}

export function runLab(cfg: LabConfig, progress?: (done: number, total: number) => void): LabRun {
  const cities = cfg.cities ?? LAB_CITIES;
  const counts = cfg.players ?? LAB_PLAYERS;
  const first = cfg.firstSeed ?? 1;
  const games: GameResult[] = [];
  const anomalies: Anomaly[] = [];
  const total = cities.length * counts.length * cfg.seeds;
  for (const city of cities)
    for (const n of counts)
      for (let i = 0; i < cfg.seeds; i++) {
        const seed = first + i;
        const profiles = (cfg.profilesFor ?? rotatingProfiles)(seed, n);
        games.push(playLabGame(seed, city, n, cfg.rules ?? {}, profiles, anomalies, cfg.deep));
        progress?.(games.length, total);
      }
  return { games, anomalies };
}

// ---------- statistiche ----------

export function quantile(xs: number[], q: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface LabSummary {
  games: number;
  finished: number;
  unreachable: number;
  roundsMedian: number;
  roundsP95: number;
  msMedian: number;
  msP95: number;
  // vittorie per posto, per numero di giocatori: quota del posto 0 rispetto all'atteso 1/n
  firstSeatEdge: Record<number, { wins: number; games: number; share: number; expected: number }>;
  winsBySeat: Record<number, number[]>;
  winsByLevel: Record<string, { wins: number; seats: number }>;
  winsByStyle: Record<string, { wins: number; seats: number }>;
  tradesPerGame: number;
  auctionsPerGame: number;
  bankruptciesPerGame: number;
  varietyPerGame: number;
  anomalies: number;
  anomalyKinds: Record<string, number>;
}

export function summarize(run: LabRun): LabSummary {
  const g = run.games;
  const fin = g.filter((x) => x.finished);
  const firstSeatEdge: LabSummary['firstSeatEdge'] = {};
  const winsBySeat: LabSummary['winsBySeat'] = {};
  const winsByLevel: LabSummary['winsByLevel'] = {};
  const winsByStyle: LabSummary['winsByStyle'] = {};
  for (const x of g) {
    winsBySeat[x.players] ??= Array(x.players).fill(0);
    const e = (firstSeatEdge[x.players] ??= { wins: 0, games: 0, share: 0, expected: 1 / x.players });
    if (x.finished) e.games++;
    if (x.winner !== null && x.winner !== undefined) {
      winsBySeat[x.players][x.winner]++;
      if (x.winner === 0) e.wins++;
    }
    x.profiles.forEach((p, i) => {
      const l = (winsByLevel[p.level] ??= { wins: 0, seats: 0 });
      const st = (winsByStyle[p.style] ??= { wins: 0, seats: 0 });
      l.seats++;
      st.seats++;
      if (x.winner === i) {
        l.wins++;
        st.wins++;
      }
    });
  }
  for (const e of Object.values(firstSeatEdge)) e.share = e.games ? e.wins / e.games : 0;
  const anomalyKinds: Record<string, number> = {};
  for (const a of run.anomalies) anomalyKinds[a.kind] = (anomalyKinds[a.kind] ?? 0) + 1;
  return {
    games: g.length,
    finished: fin.length,
    unreachable: g.length - fin.length,
    roundsMedian: quantile(fin.map((x) => x.rounds), 0.5),
    roundsP95: quantile(fin.map((x) => x.rounds), 0.95),
    msMedian: quantile(g.map((x) => x.ms), 0.5),
    msP95: quantile(g.map((x) => x.ms), 0.95),
    firstSeatEdge,
    winsBySeat,
    winsByLevel,
    winsByStyle,
    tradesPerGame: mean(g.map((x) => x.trades)),
    auctionsPerGame: mean(g.map((x) => x.auctions)),
    bankruptciesPerGame: mean(g.map((x) => x.bankruptcies)),
    varietyPerGame: mean(g.map((x) => x.kinds)),
    anomalies: run.anomalies.length,
    anomalyKinds,
  };
}

// ---------- confronto con e senza piani (C6) ----------

export interface PlanComparison {
  games: number;
  withPlans: { wins: number; seats: number; bankrupt: number; contributions: number };
  withoutPlans: { wins: number; seats: number; bankrupt: number };
  roundsMedian: number;
  roundsMedianBaseline: number;
  variety: number;
  varietyBaseline: number;
}

// 4 computer normali: due con piani e due senza, a posti alternati (seme pari: piani nei posti
// 0 e 2, dispari: nei posti 1 e 3). Regole della campagna (progetti e catene) attive. Il riferimento
// sono le stesse partite con tutti senza piani.
export function comparePlans(seeds: number, firstSeed = 1, cities: readonly string[] = LAB_CITIES): PlanComparison {
  const rules: Partial<GameRules> = { projects: true, chains: true };
  const styles = ['equilibrato', 'costruttore', 'prudente', 'mercante'] as const;
  const anomalies: Anomaly[] = [];
  const out: PlanComparison = { games: 0, withPlans: { wins: 0, seats: 0, bankrupt: 0, contributions: 0 }, withoutPlans: { wins: 0, seats: 0, bankrupt: 0 }, roundsMedian: 0, roundsMedianBaseline: 0, variety: 0, varietyBaseline: 0 };
  const rounds: number[] = [];
  const roundsBase: number[] = [];
  const variety: number[] = [];
  const varietyBase: number[] = [];
  for (const city of cities)
    for (let i = 0; i < seeds; i++) {
      const seed = firstSeed + i;
      const mix: BotProfile[] = styles.map((style, k) => ({ level: 'normale', style, plans: (k + seed) % 2 === 0 }));
      const r = playLabGame(seed, city, 4, rules, mix, anomalies);
      const b = playLabGame(seed, city, 4, rules, mix.map((p) => ({ ...p, plans: false })), anomalies);
      out.games++;
      rounds.push(r.rounds);
      roundsBase.push(b.rounds);
      variety.push(r.kinds);
      varietyBase.push(b.kinds);
      out.withPlans.contributions += r.contributions;
      mix.forEach((p, k) => {
        const side = p.plans ? out.withPlans : out.withoutPlans;
        side.seats++;
        if (r.winner === k) side.wins++;
        if (r.bankruptSeats.includes(k)) side.bankrupt++;
      });
    }
  out.roundsMedian = quantile(rounds, 0.5);
  out.roundsMedianBaseline = quantile(roundsBase, 0.5);
  out.variety = mean(variety);
  out.varietyBaseline = mean(varietyBase);
  return out;
}
