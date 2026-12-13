// Progetti cittadini (regola facoltativa "projects", pensata per la campagna): tre per città,
// ognuno con tre fasi. I giocatori di turno versano soldi; a ogni fase completata scatta un
// beneficio che vale solo con la regola attiva. Senza la regola lo stato non ha "projects" e
// nessun affitto cambia.
//
// Tutto passa dal registro delle azioni ({ type: 'contributeProject' }): annullare una mossa o
// ricaricare la partita ricalcola contributi, fasi e dividendi rigiocando il registro, quindi non
// ci sono addebiti o premi doppi. Nessun numero casuale.
import type { ProjectDef, ProjectState } from '../contracts/cycle2';
import type { GameContext, GameRules, GameState } from './state';

export type { ProjectDef, ProjectState };

// Fase con i due tipi di beneficio: dividendo per i finanziatori o affitti più alti nel quartiere.
const phases = (t: [number, number, number], group: string, d1: number, pct: number, d3: number): ProjectDef['phases'] => [
  { target: t[0], benefit: { kind: 'dividend', amount: d1 } },
  { target: t[1], benefit: { kind: 'rentBonus', group, percent: pct } },
  { target: t[2], benefit: { kind: 'dividend', amount: d3 } },
];

export const PROJECTS: readonly ProjectDef[] = [
  // Lago: liquidità e rendite
  { id: 'lago-pontile', boardId: 'lago', phases: /* @__PURE__ */ phases([120, 200, 300], 'pescatori', 15, 25, 35), minContribution: 20, maxPerTurn: 100, requiresGroup: 'pescatori' },
  { id: 'lago-mercato', boardId: 'lago', phases: /* @__PURE__ */ phases([180, 280, 400], 'bancarelle', 20, 20, 45), minContribution: 20, maxPerTurn: 120 },
  { id: 'lago-lungolago', boardId: 'lago', phases: /* @__PURE__ */ phases([240, 360, 500], 'passeggiata', 25, 20, 60), minContribution: 30, maxPerTurn: 150, requiresGroup: 'passeggiata' },
  // Alpi: pianificazione edilizia e riserve
  { id: 'alpi-stazione', boardId: 'alpi', phases: /* @__PURE__ */ phases([150, 250, 350], 'cunicoli', 15, 25, 40), minContribution: 20, maxPerTurn: 100 },
  { id: 'alpi-viadotto', boardId: 'alpi', phases: /* @__PURE__ */ phases([220, 340, 480], 'cascate', 25, 20, 55), minContribution: 30, maxPerTurn: 140, requiresGroup: 'cascate' },
  { id: 'alpi-rifugio', boardId: 'alpi', phases: /* @__PURE__ */ phases([300, 420, 600], 'cima', 30, 15, 70), minContribution: 40, maxPerTurn: 160, requiresGroup: 'cima' },
  // Venti: aste e scambi
  { id: 'venti-faro', boardId: 'venti', phases: /* @__PURE__ */ phases([280, 400, 560], 'puntafaro', 30, 15, 65), minContribution: 40, maxPerTurn: 160 },
  { id: 'venti-darsena', boardId: 'venti', phases: /* @__PURE__ */ phases([180, 280, 400], 'porticciolo', 20, 20, 45), minContribution: 20, maxPerTurn: 120, requiresGroup: 'porticciolo' },
  { id: 'venti-terrazze', boardId: 'venti', phases: /* @__PURE__ */ phases([240, 360, 500], 'vigne', 25, 20, 60), minContribution: 30, maxPerTurn: 150, requiresGroup: 'vigne' },
];

export function findProject(id: string): ProjectDef | undefined {
  return PROJECTS.find((p) => p.id === id);
}

export function projectsFor(boardId: string): ProjectDef[] {
  return PROJECTS.filter((p) => p.boardId === boardId);
}

// La città del tabellone, riconosciuta dai quartieri (gli id dei quartieri sono unici fra tutti i
// tabelloni). null per i tabelloni di prima e per quelli dell'editor.
export function cityOf(ctx: Pick<GameContext, 'board'>): 'lago' | 'alpi' | 'venti' | null {
  const groups = new Set(ctx.board.groups.map((g) => g.id));
  if (groups.has('pescatori') && groups.has('bancarelle')) return 'lago';
  if (groups.has('alpeggio') && groups.has('cunicoli')) return 'alpi';
  if (groups.has('casebianche') && groups.has('porticciolo')) return 'venti';
  return null;
}

// Stato iniziale dei progetti per il tabellone ({} se la città non ne ha).
export function initProjects(ctx: Pick<GameContext, 'board'>): Record<string, ProjectState> {
  const city = cityOf(ctx);
  const out: Record<string, ProjectState> = {};
  if (!city) return out;
  for (const def of projectsFor(city)) {
    out[def.id] = { id: def.id, boardId: def.boardId, stage: 0, progress: 0, target: def.phases[0].target, contributors: {}, completed: false };
  }
  return out;
}

function ownsStreetIn(state: GameState, ctx: GameContext, player: number, group: string): boolean {
  return ctx.board.spaces.some((s) => s.type === 'property' && s.group === group && state.ownership[s.id]?.owner === player);
}

// Giocatori che possono versare nel progetto: in gioco e, se serve, con una via del quartiere.
function eligiblePlayers(state: GameState, ctx: GameContext, def: ProjectDef): number {
  return state.players.filter((q) => !q.bankrupt && (!def.requiresGroup || ownsStreetIn(state, ctx, q.id, def.requiresGroup))).length;
}

// Parte equa: finché la fase in corso non è rimasta aperta per un giro intero, ognuno può versarne
// al massimo la sua parte (obiettivo diviso per chi può versare). Così chi gioca per primo non si
// prende da solo la fase più conveniente. Restituisce il tetto per "player" (Infinity = nessuno).
export function fairShareLeft(state: GameState, ctx: GameContext, projectId: string, player: number): number {
  const def = findProject(projectId);
  const p = state.projects?.[projectId];
  if (!def || !p || p.completed) return Infinity;
  const [round, seat] = p.opened ?? [1, 0];
  const span = Math.max(1, Math.floor(state.rules?.projectFairRounds ?? 1));
  const fresh = (state.round >= round && state.round < round + span) || (state.round === round + span && state.current < seat);
  if (!fresh) return Infinity;
  const share = Math.ceil(p.target / Math.max(1, eligiblePlayers(state, ctx, def)));
  return Math.max(0, share - (p.stageSpent?.[player] ?? 0));
}

// Contributo massimo che "player" può versare adesso (0 = non può). Il minimo è def.minContribution,
// salvo quando per chiudere la fase (o per arrivare alla propria parte equa) manca meno: allora si
// può versare esattamente quel resto.
export function contributionLimit(state: GameState, ctx: GameContext, projectId: string, player: number): number {
  const def = findProject(projectId);
  const p = state.projects?.[projectId];
  if (!def || !p || p.completed || !state.rules?.projects) return 0;
  if (state.current !== player || state.trade || (state.phase !== 'roll' && state.phase !== 'endTurn')) return 0;
  const me = state.players[player];
  if (!me || me.bankrupt || me.money <= 0) return 0;
  if (def.requiresGroup && !ownsStreetIn(state, ctx, player, def.requiresGroup)) return 0;
  const fair = fairShareLeft(state, ctx, projectId, player);
  const left = Math.min(def.maxPerTurn - (p.turnSpent ?? 0), p.target - p.progress, me.money, fair);
  if (left <= 0) return 0;
  const min = Math.min(def.minContribution, p.target - p.progress, fair);
  return left >= min ? left : 0;
}

// Minimo accettato in questo momento da chi è di turno (il resto della fase o della parte equa
// se è più piccolo del minimo).
export function contributionMin(state: GameState, projectId: string, ctx?: GameContext): number {
  const def = findProject(projectId);
  const p = state.projects?.[projectId];
  if (!def || !p) return 0;
  const fair = ctx ? fairShareLeft(state, ctx, projectId, state.current) : Infinity;
  return Math.min(def.minContribution, Math.max(0, p.target - p.progress), fair);
}

// Applica un contributo già controllato (chiamata da applyAction). Restituisce un errore o null.
export function applyContribution(state: GameState, ctx: GameContext, projectId: string, amount: number): 'err.notNow' | 'err.badAmount' | null {
  const limit = contributionLimit(state, ctx, projectId, state.current);
  if (!limit) return 'err.notNow';
  const n = Math.floor(amount);
  if (!Number.isFinite(amount) || n !== amount || n < contributionMin(state, projectId, ctx) || n > limit) return 'err.badAmount';
  const p = state.projects![projectId];
  const def = findProject(projectId)!;
  state.players[state.current].money -= n;
  p.progress += n;
  p.turnSpent = (p.turnSpent ?? 0) + n;
  p.contributors[state.current] = (p.contributors[state.current] ?? 0) + n;
  p.stageSpent = { ...p.stageSpent, [state.current]: (p.stageSpent?.[state.current] ?? 0) + n };
  if (p.progress >= p.target) {
    p.stage++;
    p.progress = 0;
    p.opened = [state.round, state.current];
    delete p.stageSpent;
    p.completed = p.stage >= def.phases.length;
    p.target = p.completed ? 0 : def.phases[p.stage].target;
  }
  return null;
}

// Moltiplicatore degli affitti di un quartiere per i progetti completati (1 = niente).
export function projectRentFactor(state: Pick<GameState, 'projects' | 'rules'>, group: string | undefined): number {
  if (!group || !state.projects || !state.rules?.projects) return 1;
  let f = 1;
  for (const p of Object.values(state.projects)) {
    const def = findProject(p.id);
    if (!def) continue;
    def.phases.slice(0, p.stage).forEach((ph) => {
      if (ph.benefit.kind === 'rentBonus' && ph.benefit.group === group) f *= 1 + ph.benefit.percent / 100;
    });
  }
  return f;
}

// Dividendo totale per giro di un progetto (somma delle fasi completate di tipo dividendo).
export function projectDividend(p: ProjectState): number {
  const def = findProject(p.id);
  if (!def) return 0;
  return def.phases.slice(0, p.stage).reduce((sum, ph) => sum + (ph.benefit.kind === 'dividend' ? ph.benefit.amount : 0), 0);
}

// Divide "amount" tra i finanziatori ancora in gioco, in proporzione: parti intere, il resto a chi
// ha dato di più (a pari merito il posto più basso). Restituisce i pagamenti per giocatore.
export function splitDividend(state: GameState, p: ProjectState, amount: number): Record<number, number> {
  const alive = Object.entries(p.contributors)
    .map(([id, v]) => [Number(id), v] as const)
    .filter(([id, v]) => v > 0 && state.players[id] && !state.players[id].bankrupt);
  const total = alive.reduce((s, [, v]) => s + v, 0);
  const out: Record<number, number> = {};
  if (!total || amount <= 0) return out;
  let given = 0;
  for (const [id, v] of alive) {
    out[id] = Math.floor((amount * v) / total);
    given += out[id];
  }
  const top = alive.reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a));
  out[top[0]] += amount - given;
  return out;
}

// La banca paga i dividendi in questo giro? (regola projectDividendFrom, assente = sempre)
export function dividendsOpen(state: Pick<GameState, 'round' | 'rules'>): boolean {
  const from = state.rules?.projectDividendFrom;
  return !from || state.round >= from;
}

// Inizio di un nuovo giro: la banca paga i dividendi dei progetti. Ordine fisso: progetti nell'ordine
// di PROJECTS. Restituisce il totale pagato per giocatore (per le prove).
export function payProjectDividends(state: GameState): Record<number, number> {
  const paid: Record<number, number> = {};
  if (!state.projects || !state.rules?.projects || !dividendsOpen(state)) return paid;
  for (const def of PROJECTS) {
    const p = state.projects[def.id];
    if (!p) continue;
    const amount = projectDividend(p);
    for (const [id, v] of Object.entries(splitDividend(state, p, amount))) {
      if (!v) continue;
      state.players[Number(id)].money += v;
      paid[Number(id)] = (paid[Number(id)] ?? 0) + v;
    }
  }
  return paid;
}

// Cambio di turno: il limite per turno riparte da zero.
export function resetProjectTurn(state: GameState): void {
  for (const p of Object.values(state.projects ?? {})) delete p.turnSpent;
}

// Vista per l'interfaccia (stessi campi richiesti dal contratto).
export function projectView(state: GameState): ProjectState[] {
  return PROJECTS.filter((d) => state.projects?.[d.id]).map((d) => structuredClone(state.projects![d.id]));
}

// Ciclo 3 (L11): con i progetti il vantaggio di chi gioca per primo è più grande (a 4 giocatori il posto 0
// vince il 28% delle partite invece del 25%). Raddoppiare il bonus di posto (Ƒ30 → Ƒ60 in più per ogni
// posto dopo il primo) lo riporta come nella classica senza cambiare durata, fallimenti e versamenti
// (misure in docs/bilanciamento-ciclo-3.md). Da usare nella preparazione al posto del bonus di sempre:
//   seatBonus: bonusOn ? seatBonusFor(rules, SEAT_BONUS) : 0
// Senza progetti restituisce `base` com'è: la partita classica non cambia.
export const CITY_SEAT_BONUS_FACTOR = 2;
export function seatBonusFor(rules: Partial<Pick<GameRules, 'projects'>>, base: number): number {
  return rules.projects ? base * CITY_SEAT_BONUS_FACTOR : base;
}
