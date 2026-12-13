// Piani concorrenti dei computer per le regole della campagna (C6): progetti cittadini, catene di
// conseguenze e riserva. Si aggiungono ai piani di sempre (costruire, completare quartieri) senza
// toccarli: con progetti e catene spenti chooseBotAction non chiama questo modulo, quindi le partite
// classiche restano identiche.
//
// Solo dati pubblici (soldi, proprietà, fasi dei progetti, opzioni della propria catena): mai le
// carte, i dadi futuri o gli obiettivi segreti altrui. Il lavoro è limitato da "budget" (numero di
// piani valutati), quindi il tempo non dipende dal dispositivo.
import type { BotPlan } from '../contracts/cycle2';
import { DEFAULT_BOT, botKnobs } from './bot';
import { rentExposure, rivalThreats } from './botPlan';
import { chainMaxCost, findChain } from './chains';
import { contributionLimit, contributionMin, findProject, PROJECTS, projectDividend } from './projects';
import { actingPlayer, computeRent, type Action } from './rules';
import type { GameContext, GameState } from './state';

export type { BotPlan };

// Piani valutati al massimo per decisione.
export const PLAN_BUDGET = 12;
// Giri considerati per il valore di un dividendo in una partita senza limite.
export const OPEN_HORIZON = 15;

// Riserva del giocatore per i piani della campagna: la riserva del suo carattere o l'affitto più
// caro che rischia, se è più alto (stessa idea di buildSafety).
export function planReserve(state: GameState, ctx: GameContext, me: number): number {
  const k = botKnobs(state.players[me]?.bot ?? DEFAULT_BOT);
  const exp = rentExposure(state, ctx, me);
  return Math.max(k.reserve, Math.round(exp.max * (k.buildSafety || 0.4)), 100);
}

function roundsLeft(state: GameState): number {
  const max = state.rules?.maxRounds;
  return max ? Math.max(0, max - state.round) : OPEN_HORIZON;
}

function ownsIn(state: GameState, ctx: GameContext, me: number, group: string): number {
  return ctx.board.spaces.filter((s) => s.type === 'property' && s.group === group && state.ownership[s.id]?.owner === me).length;
}

// Valore atteso, per il giocatore, di completare la fase in corso di un progetto versando "amount".
function projectValue(state: GameState, ctx: GameContext, me: number, projectId: string, amount: number): { value: number; reasons: string[] } {
  const def = findProject(projectId)!;
  const p = state.projects![projectId];
  const reasons: string[] = [];
  const phase = def.phases[p.stage];
  if (!phase) return { value: 0, reasons };
  const left = roundsLeft(state);
  // quota dei contributi dopo il versamento
  const mine = (p.contributors[me] ?? 0) + amount;
  const total = Object.values(p.contributors).reduce((a, b) => a + b, 0) + amount;
  const share = total ? mine / total : 0;
  const finishes = p.progress + amount >= p.target;
  // probabilità che la fase si chiuda: subito se il versamento basta, altrimenti dipende da quanto manca
  const closeOdds = finishes ? 1 : Math.max(0.15, 1 - (p.target - p.progress - amount) / p.target);
  let value = 0;
  if (phase.benefit.kind === 'dividend') {
    const perRound = projectDividend({ ...p, stage: p.stage + 1 }) - projectDividend(p);
    value = perRound * share * Math.max(0, left - 1) * closeOdds;
    reasons.push('dividend');
  } else {
    const group = phase.benefit.group;
    const streets = ownsIn(state, ctx, me, group);
    if (streets) {
      const ids = ctx.board.spaces.filter((s) => s.type === 'property' && s.group === group).map((s) => s.id);
      const rent = ids.filter((id) => state.ownership[id]?.owner === me).reduce((sum, id) => sum + computeRent(state, ctx, id, 7), 0);
      // circa una fermata ogni 10 turni altrui per casella, per giro
      const others = state.players.filter((q) => !q.bankrupt && q.id !== me).length;
      value = rent * (phase.benefit.percent / 100) * 0.1 * others * left * closeOdds;
      reasons.push('rentBonus');
    }
  }
  if (finishes) reasons.push('phaseCloses');
  if (left <= 2) reasons.push('endNear');
  return { value: Math.round(value), reasons };
}

// Piani della campagna per "me", dal migliore. Il primo è quello che il computer seguirebbe.
export function botPlans(state: GameState, ctx: GameContext, me: number, budget = PLAN_BUDGET): BotPlan[] {
  const plans: BotPlan[] = [];
  const endTurn: Action = { type: 'endTurn' };
  const reserve = planReserve(state, ctx, me);
  const money = state.players[me]?.money ?? 0;
  const threats = rivalThreats(state, ctx, me).length;
  const easy = state.players[me]?.bot?.level === 'facile';
  let work = 0;
  // catene in sospeso: valore atteso di ogni opzione
  for (const pend of state.chains?.pending ?? []) {
    if (pend.player !== me || work >= budget) continue;
    const def = findChain(pend.chainId);
    if (!def) continue;
    work++;
    const fb = def.options.find((o) => o.id === def.fallback)!;
    let best = fb;
    let bestValue = -Infinity;
    const reasons: string[] = [];
    for (const opt of def.options) {
      if (opt.now < 0 && money + opt.now < reserve) {
        reasons.push('reserveLow');
        continue;
      }
      const cond = opt.later.ifOwnsGroupStreet;
      const holds = !cond ? 1 : ownsIn(state, ctx, me, cond) ? 0.85 : 0.1;
      const lateOk = opt.later.delay < roundsLeft(state) ? 1 : 0;
      const v = opt.now + opt.later.amount * holds * lateOk * 0.9;
      if (v > bestValue) {
        bestValue = v;
        best = opt;
      }
    }
    if (easy) best = fb;
    if (best !== fb) reasons.push('chainValue');
    plans.push({ kind: 'chain', target: def.id, score: 1000 + bestValue, reasons, abandonCost: 0, fallback: { type: 'chooseChain', chainId: def.id, option: def.fallback }, action: { type: 'chooseChain', chainId: def.id, option: best.id } });
  }
  // progetti: versare per chiudere una fase quando conviene e la riserva regge
  for (const def of PROJECTS) {
    if (work >= budget || !state.projects?.[def.id]) continue;
    const limit = contributionLimit(state, ctx, def.id, me);
    if (!limit) continue;
    work++;
    const p = state.projects[def.id];
    const min = contributionMin(state, def.id);
    const spendable = Math.max(0, money - reserve);
    const amount = Math.min(limit, p.target - p.progress, spendable);
    const reasons: string[] = [];
    if (amount < min) {
      reasons.push('reserveLow');
      continue;
    }
    if (threats && !easy) reasons.push('rivalThreat');
    const { value, reasons: why } = projectValue(state, ctx, me, def.id, amount);
    reasons.push(...why);
    const mine = p.contributors[me] ?? 0;
    // soldi già versati in questa fase da me: costo di abbandono
    const total = Object.values(p.contributors).reduce((a, b) => a + b, 0);
    const abandonCost = total ? Math.round((p.progress * mine) / total) : 0;
    const score = value - amount * (threats && !easy ? 1.3 : 1) + abandonCost * 0.5;
    plans.push({ kind: 'project', target: def.id, score, reasons, abandonCost, fallback: endTurn, action: { type: 'contributeProject', projectId: def.id, amount } });
  }
  // riserva: piano di ripiego sempre presente
  plans.push({ kind: 'reserve', target: 'cash', score: 0, reasons: money < reserve ? ['reserveLow'] : [], abandonCost: 0, fallback: endTurn });
  return plans.sort((a, b) => b.score - a.score || a.kind.localeCompare(b.kind) || a.target.localeCompare(b.target));
}

// Azione della campagna per chi deve agire adesso (null = nessuna: si prosegue come sempre).
// Le catene si scelgono subito; i progetti solo se il piano vale più della riserva.
export function planAction(state: GameState, ctx: GameContext): Action | null {
  if (!state.rules?.projects && !state.rules?.chains) return null;
  if (state.trade || (state.phase !== 'roll' && state.phase !== 'endTurn')) return null;
  const me = actingPlayer(state);
  if (state.players[me].money < 0) return null;
  // senza piani: per le catene la via semplice, nessun progetto
  if (state.players[me].bot?.plans === false) {
    const pending = state.chains?.pending.find((p) => p.player === me);
    return pending ? (botPlans(state, ctx, me).find((p) => p.kind === 'chain')?.fallback ?? null) : null;
  }
  for (const plan of botPlans(state, ctx, me)) {
    if (plan.kind === 'chain') return plan.action ?? plan.fallback;
    if (plan.kind === 'project' && plan.score > 0 && state.phase === 'endTurn' && plan.action) return plan.action;
    if (plan.kind === 'reserve' || plan.score <= 0) return null;
  }
  return null;
}

// Costo massimo di una catena (per gli avvisi): riesportato per comodità dei test.
export { chainMaxCost };
