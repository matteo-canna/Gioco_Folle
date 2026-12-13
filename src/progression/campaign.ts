// Campagna (C2): tappe, valutazione degli obiettivi, medaglie e avanzamento. Modulo puro: niente
// DOM, niente archiviazione (l'interfaccia salva CampaignProgress con safeWrite, C12).
// La campagna è una modalità locale facoltativa: le partite classiche non la toccano.
import { applyAction, actingPlayer, completeGroups, createGame, netWorth, openRound, cityOf, type Action, type GameContext, type GameState, type PlayerSetup } from '../engine';
import { CONTENT_VERSION, CYCLE2_DATA_VERSION, type CampaignProgress, type Medal, type StageDef, type StageGoal, type StageId, type StageOutcome, type StageRecord, type StageView } from '../contracts/cycle2';
import { STAGES } from './campaignStages';

export { STAGES };

// Partite ricordate per tappa (per non contare due volte la stessa).
export const MAX_STAGE_GAMES = 20;
// Nomi degli avversari (nomi propri, uguali in ogni lingua).
export const OPPONENT_NAMES = ['Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Gina', 'Ivo'];

export function findStage(id: string): StageDef | undefined {
  return STAGES.find((s) => s.id === id);
}

// ---------- validazione ----------

// Controlla i dati della campagna: id unici, riferimenti, caselle esistenti, avversari, rami,
// assenza di cicli bloccanti e raggiungibilità di ogni tappa. [] = tutto a posto.
// "spaceIds" dà gli id delle caselle per tabellone (passato da chi ha i dati, per restare puro).
export function validateCampaign(stages: readonly StageDef[] = STAGES, spaceIds?: (boardId: string) => Set<string>): string[] {
  const errors: string[] = [];
  const byId = new Map<string, StageDef>();
  for (const s of stages) {
    if (byId.has(s.id)) errors.push(`${s.id}: id duplicato`);
    byId.set(s.id, s);
  }
  for (const s of stages) {
    for (const r of [...s.requires, ...s.next]) if (!byId.has(r)) errors.push(`${s.id}: riferimento a ${r} inesistente`);
    for (const n of s.next) if (byId.get(n) && !byId.get(n)!.requires.includes(s.id)) errors.push(`${s.id}: ${n} non la richiede`);
    for (const r of s.requires) if (byId.get(r) && !byId.get(r)!.next.includes(s.id)) errors.push(`${s.id}: ${r} non la sblocca`);
    if (s.opponents.length < 1 || s.opponents.length > 7) errors.push(`${s.id}: avversari fuori misura`);
    if (s.maxRounds < 4) errors.push(`${s.id}: limite di giri troppo basso`);
    if (s.setup.money && s.setup.money.length > s.opponents.length + 1) errors.push(`${s.id}: soldi per posti inesistenti`);
    const ids = spaceIds?.(s.boardId);
    for (const [space, [seat, houses]] of Object.entries(s.setup.owned ?? {})) {
      if (ids && !ids.has(space)) errors.push(`${s.id}: casella ${space} inesistente`);
      if (seat < 0 || seat > s.opponents.length) errors.push(`${s.id}: posto ${seat} inesistente`);
      if (houses < 0 || houses > 5) errors.push(`${s.id}: case non valide su ${space}`);
    }
  }
  // cicli: ordinamento topologico sulle dipendenze
  const indeg = new Map(stages.map((s) => [s.id, 0]));
  for (const s of stages) for (const n of s.next) if (indeg.has(n)) indeg.set(n, indeg.get(n)! + 1);
  const queue = stages.filter((s) => indeg.get(s.id) === 0).map((s) => s.id);
  const reached = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    reached.add(id);
    for (const n of byId.get(id)?.next ?? []) {
      if (!indeg.has(n)) continue;
      indeg.set(n, indeg.get(n)! - 1);
      if (indeg.get(n) === 0) queue.push(n);
    }
  }
  for (const s of stages) if (!reached.has(s.id)) errors.push(`${s.id}: ciclo bloccante`);
  // raggiungibilità dall'inizio (basta una delle tappe richieste)
  const open = new Set(stages.filter((s) => s.requires.length === 0).map((s) => s.id));
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of stages) if (!open.has(s.id) && s.requires.some((r) => open.has(r))) open.add(s.id), (grew = true);
  }
  for (const s of stages) if (!open.has(s.id)) errors.push(`${s.id}: irraggiungibile`);
  // ogni capitolo: sei tappe, una finale, almeno un ramo
  for (const ch of new Set(stages.map((s) => s.chapter))) {
    const list = stages.filter((s) => s.chapter === ch);
    if (list.filter((s) => s.finale).length !== 1) errors.push(`${ch}: serve una sola finale`);
    if (!list.some((s) => s.branch)) errors.push(`${ch}: manca una biforcazione`);
  }
  return errors;
}

// ---------- partita di una tappa ----------

// Crea la partita della tappa sul tabellone giusto (ctx deve essere quello di def.boardId).
// "seed" sostituisce quello della tappa (per una nuova prova con dadi diversi).
export function createStageGame(id: StageId, ctx: GameContext, humanName = 'Tu', seed?: number): GameState {
  const def = findStage(id);
  if (!def) throw new Error(`Tappa sconosciuta: ${id}`);
  if (cityOf(ctx) !== def.boardId) throw new Error(`La tappa ${id} si gioca su ${def.boardId}`);
  const players: PlayerSetup[] = [{ name: humanName }, ...def.opponents.map((bot, i) => ({ name: OPPONENT_NAMES[i], isBot: true, bot: { ...bot } }))];
  const s = createGame(players, ctx, { seatBonus: 0, ...def.setup.rules, maxRounds: def.maxRounds }, seed ?? def.setup.seed);
  def.setup.money?.forEach((m, i) => {
    if (s.players[i]) s.players[i].money = m;
  });
  for (const [space, [seat, houses]] of Object.entries(def.setup.owned ?? {})) s.ownership[space] = { owner: seat, houses, mortgaged: false };
  def.setup.positions?.forEach((pos, i) => {
    if (s.players[i]) s.players[i].position = pos;
  });
  s.history = [s.players.map((p) => netWorth(s, ctx, p.id))];
  return openRound(s, ctx);
}

// ---------- valutazione ----------

const SEAT = 0;

function housesOf(s: GameState, seat: number): number {
  return Object.values(s.ownership).reduce((n, o) => n + (o.owner === seat ? o.houses : 0), 0);
}

function goalTarget(g: StageGoal): number {
  switch (g.kind) {
    case 'worth':
    case 'cash':
    case 'minCash':
    case 'rentReceived':
    case 'houses':
    case 'built':
    case 'auctionsWon':
    case 'trades':
    case 'chains':
      return g.min;
    case 'groups':
      return g.count;
    case 'project':
      return g.stage;
    case 'noMortgage':
      return 0;
    case 'survive':
    case 'win':
      return 1;
  }
}

// Valore istantaneo di un obiettivo sullo stato (per quelli che dipendono solo dallo stato).
function snapshotValue(g: StageGoal, s: GameState, ctx: GameContext): number {
  const me = s.players[SEAT];
  switch (g.kind) {
    case 'worth':
      return me.bankrupt ? 0 : netWorth(s, ctx, SEAT);
    case 'cash':
      return me.bankrupt ? 0 : me.money;
    case 'rentReceived':
      return s.stats[SEAT]?.rentReceived ?? 0;
    case 'groups':
      return me.bankrupt ? 0 : completeGroups(s, ctx, SEAT);
    case 'houses':
      return housesOf(s, SEAT);
    case 'built':
      return s.stats[SEAT]?.built ?? 0;
    case 'trades':
      return s.stats[SEAT]?.trades ?? 0;
    case 'project':
      return s.projects?.[g.projectId]?.stage ?? 0;
    case 'noMortgage':
      return Object.values(s.ownership).filter((o) => o.owner === SEAT && o.mortgaged).length;
    default:
      return 0;
  }
}

// Segue una partita mossa per mossa e calcola gli obiettivi (anche quelli "nel tempo").
export class StageTracker {
  private best: number[];
  private minCash: number;
  private auctions = 0;
  private chains = 0;
  private last: GameState;
  private moves = 0;

  constructor(
    private readonly def: StageDef,
    private readonly ctx: GameContext,
    initial: GameState,
  ) {
    this.last = initial;
    this.minCash = initial.players[SEAT].money;
    this.best = this.goals().map((g) => snapshotValue(g, initial, ctx));
  }

  private goals(): StageGoal[] {
    return [this.def.main, ...this.def.optional];
  }

  push(prev: GameState, next: GameState, action: Action): void {
    this.moves++;
    // asta vinta dal giocatore
    const a = prev.auction;
    if (a && (!next.auction || next.auction.spaceId !== a.spaceId) && next.ownership[a.spaceId]?.owner === SEAT && prev.ownership[a.spaceId]?.owner !== SEAT) this.auctions++;
    // conseguenze delle catene arrivate a scadenza e pagate
    const added = (next.chains?.total ?? 0) - (prev.chains?.total ?? 0);
    if (added > 0) this.chains += (next.chains?.resolved ?? []).slice(-added).filter((r) => r.player === SEAT && r.outcome === 'paid').length;
    // contanti dopo le proprie mosse (quelle che il giocatore controlla)
    if (actingPlayer(prev) === SEAT && action.type !== 'roll') this.minCash = Math.min(this.minCash, next.players[SEAT].money);
    if (action.type === 'roll' && prev.current === SEAT && next.phase !== 'buy' && next.phase !== 'cardChoice') this.minCash = Math.min(this.minCash, next.players[SEAT].money);
    this.goals().forEach((g, i) => {
      this.best[i] = Math.max(this.best[i], snapshotValue(g, next, this.ctx));
    });
    this.last = next;
  }

  outcome(): StageOutcome {
    const s = this.last;
    const finished = s.phase === 'gameOver';
    const me = s.players[SEAT];
    const results = this.goals().map((g, i) => {
      let value: number;
      switch (g.kind) {
        case 'minCash':
          value = this.minCash;
          break;
        case 'auctionsWon':
          value = this.auctions;
          break;
        case 'chains':
          value = this.chains;
          break;
        case 'survive':
          value = finished && !me.bankrupt ? 1 : 0;
          break;
        case 'win':
          value = finished && (s.winner === SEAT || (!!s.rules?.teams && s.winner !== null && s.players[s.winner]?.team === me.team)) ? 1 : 0;
          break;
        case 'noMortgage':
          value = snapshotValue(g, s, this.ctx);
          break;
        default:
          value = 'when' in g && g.when === 'end' ? snapshotValue(g, s, this.ctx) : this.best[i];
      }
      const target = goalTarget(g);
      let met: boolean;
      if (g.kind === 'noMortgage') met = finished && value === 0 && !me.bankrupt;
      else if ('when' in g && g.when === 'end') met = finished && value >= target;
      else if (g.kind === 'minCash') met = finished && !me.bankrupt && value >= target;
      else met = value >= target;
      return { value, target, met };
    });
    const main = results[0].met;
    const optional: [boolean, boolean] = [results[1].met, results[2].met];
    return {
      stageId: this.def.id,
      main,
      optional,
      medal: medalFor(main, optional),
      values: [results[0].value, results[1].value, results[2].value],
      targets: [results[0].target, results[1].target, results[2].target],
      finished,
      rounds: s.round,
    };
  }
}

export function medalFor(main: boolean, optional: readonly boolean[]): Medal {
  if (!main) return 'none';
  const n = optional.filter(Boolean).length;
  return n >= 2 ? 'oro' : n === 1 ? 'argento' : 'bronzo';
}

// Esito di una tappa dal registro: rigioca le azioni (si ferma alla prima non valida).
export function evaluateStage(def: StageDef, initial: GameState, actions: readonly Action[], ctx: GameContext): StageOutcome {
  const replayCtx: GameContext = { board: ctx.board, cards: ctx.cards };
  const t = new StageTracker(def, replayCtx, initial);
  let s = initial;
  for (const a of actions) {
    let next: GameState;
    try {
      next = applyAction(s, a, replayCtx);
    } catch {
      break;
    }
    t.push(s, next, a);
    s = next;
  }
  return t.outcome();
}

// ---------- avanzamento ----------

const MEDAL_RANK: Record<Medal, number> = { none: 0, bronzo: 1, argento: 2, oro: 3 };

export function emptyCampaign(): CampaignProgress {
  return { version: CYCLE2_DATA_VERSION, contentVersion: CONTENT_VERSION, stages: {} };
}

function emptyRecord(): StageRecord {
  return { best: 'none', optional: [false, false], attempts: 0, games: [] };
}

export function isCompleted(p: CampaignProgress, id: StageId): boolean {
  return MEDAL_RANK[p.stages[id]?.best ?? 'none'] > 0;
}

export function stageViews(p: CampaignProgress, stages: readonly StageDef[] = STAGES): StageView[] {
  return stages.map((s) => {
    const r = p.stages[s.id];
    const completed = isCompleted(p, s.id);
    const available = s.requires.length === 0 || s.requires.some((id) => isCompleted(p, id));
    return { id: s.id, state: completed ? 'completed' : available ? 'available' : 'locked', medal: r?.best ?? 'none', optional: r ? [...r.optional] as [boolean, boolean] : [false, false], requires: [...s.requires] };
  });
}

// Registra l'esito di una prova finita. Idempotente: la stessa partita (gameKey) non conta due volte.
// Le medaglie non peggiorano mai; i facoltativi restano completati una volta ottenuti.
export function recordStage(p: CampaignProgress, outcome: StageOutcome, gameKey: string): CampaignProgress {
  const out = structuredClone(p);
  if (!findStage(outcome.stageId) || !outcome.finished) return out;
  const r = (out.stages[outcome.stageId] ??= emptyRecord());
  if (r.games.includes(gameKey)) return out;
  r.games = [...r.games, gameKey].slice(-MAX_STAGE_GAMES);
  r.attempts++;
  if (MEDAL_RANK[outcome.medal] > MEDAL_RANK[r.best]) r.best = outcome.medal;
  r.optional = [r.optional[0] || (outcome.main && outcome.optional[0]), r.optional[1] || (outcome.main && outcome.optional[1])];
  if (outcome.main && (r.bestRounds === undefined || outcome.rounds < r.bestRounds)) r.bestRounds = outcome.rounds;
  if (out.current?.stageId === outcome.stageId) delete out.current;
  return out;
}

// Tappa in corso (per riprendere la campagna). save è il salvataggio della partita (SaveFile).
export function setCurrentStage(p: CampaignProgress, id: StageId | null, save?: unknown): CampaignProgress {
  const out = structuredClone(p);
  if (!id || !findStage(id)) delete out.current;
  else out.current = { stageId: id, ...(save !== undefined ? { save } : {}) };
  return out;
}

// Prossima tappa da proporre: quella in corso, altrimenti la prima disponibile non completata.
export function nextStage(p: CampaignProgress): StageId | null {
  if (p.current && findStage(p.current.stageId)) return p.current.stageId;
  return stageViews(p).find((v) => v.state === 'available')?.id ?? null;
}

// Unione di due avanzamenti (profilo importato): medaglia migliore, facoltativi in unione,
// partite in unione (tentativi = partite diverse conosciute). Idempotente.
export function mergeCampaign(a: CampaignProgress, b: CampaignProgress): CampaignProgress {
  const out = structuredClone(a);
  for (const [id, rb] of Object.entries(b.stages)) {
    const ra = out.stages[id];
    if (!ra) {
      out.stages[id] = structuredClone(rb);
      continue;
    }
    const games = [...new Set([...ra.games, ...rb.games])];
    out.stages[id] = {
      best: MEDAL_RANK[rb.best] > MEDAL_RANK[ra.best] ? rb.best : ra.best,
      optional: [ra.optional[0] || rb.optional[0], ra.optional[1] || rb.optional[1]],
      attempts: Math.max(ra.attempts, rb.attempts, games.length),
      games: games.slice(-MAX_STAGE_GAMES),
      ...(ra.bestRounds !== undefined || rb.bestRounds !== undefined ? { bestRounds: Math.min(ra.bestRounds ?? Infinity, rb.bestRounds ?? Infinity) } : {}),
    };
  }
  return out;
}

const MEDALS: Medal[] = ['none', 'bronzo', 'argento', 'oro'];

// Lettura tollerante: scarta tappe sconosciute e valori strani.
export function parseCampaign(raw: unknown): CampaignProgress {
  const out = emptyCampaign();
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  if (typeof o.version === 'number' && o.version > CYCLE2_DATA_VERSION) return out;
  const stages = o.stages && typeof o.stages === 'object' ? (o.stages as Record<string, unknown>) : {};
  for (const [id, v] of Object.entries(stages)) {
    if (!findStage(id) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const opt = Array.isArray(r.optional) ? r.optional : [];
    out.stages[id] = {
      best: MEDALS.includes(r.best as Medal) ? (r.best as Medal) : 'none',
      optional: [opt[0] === true, opt[1] === true],
      attempts: Number.isFinite(Number(r.attempts)) && Number(r.attempts) >= 0 ? Math.floor(Number(r.attempts)) : 0,
      games: Array.isArray(r.games) ? [...new Set(r.games.filter((g): g is string => typeof g === 'string'))].slice(-MAX_STAGE_GAMES) : [],
      ...(Number.isFinite(Number(r.bestRounds)) && Number(r.bestRounds) > 0 ? { bestRounds: Math.floor(Number(r.bestRounds)) } : {}),
    };
  }
  const cur = o.current as Record<string, unknown> | undefined;
  if (cur && typeof cur.stageId === 'string' && findStage(cur.stageId)) out.current = { stageId: cur.stageId, ...(cur.save !== undefined ? { save: cur.save } : {}) };
  return out;
}
