// Valutazioni su più turni per il computer. Usa solo ciò che ogni giocatore vede sul tavolo:
// posizioni, proprietà, case, soldi. Niente dadi futuri, carte da pescare o offerte segrete.
// Le probabilità dei dadi sono quelle teoriche di due dadi a sei facce (doppi e Caserma ignorati).
import { computeRent, ownsWholeGroup, sameTeam } from './rules';
import type { GameContext, GameState } from './state';
import type { PropertySpace } from './types';

// Probabilità di ogni totale con due dadi (indice = totale, 0 e 1 valgono zero).
export const DICE_ODDS: readonly number[] = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map((n) => n / 36);

// Turni guardati in avanti dalle valutazioni (circa un terzo di giro).
export const LOOKAHEAD_TURNS = 3;

// Probabilità che una pedina in "from" si fermi su "target" in uno dei prossimi "turns" lanci.
// Somma le probabilità di arrivo a ogni lancio (una pedina non si ferma due volte sulla stessa
// casella in tre lanci, quindi la somma resta sotto 1).
export function reachOdds(size: number, from: number, target: number, turns = LOOKAHEAD_TURNS): number {
  if (size <= 0) return 0;
  let dist = new Map<number, number>([[((from % size) + size) % size, 1]]);
  let hit = 0;
  for (let t = 0; t < turns; t++) {
    const next = new Map<number, number>();
    for (const [pos, p] of dist) {
      for (let total = 2; total <= 12; total++) {
        const to = (pos + total) % size;
        const q = p * DICE_ODDS[total];
        if (to === target) hit += q;
        else next.set(to, (next.get(to) ?? 0) + q);
      }
    }
    dist = next;
  }
  return Math.min(1, hit);
}

function streets(ctx: GameContext, group: string): PropertySpace[] {
  return ctx.board.spaces.filter((s): s is PropertySpace => s.type === 'property' && s.group === group);
}

function indexOf(ctx: GameContext, id: string): number {
  return ctx.board.spaces.findIndex((s) => s.id === id);
}

function rival(state: GameState, me: number, other: number): boolean {
  return other !== me && !state.players[other]?.bankrupt && !sameTeam(state, me, other);
}

// Situazione di un quartiere visto da un giocatore:
//  complete: è tutto suo; oneAway: gli manca una via; open: nessun altro ne ha;
//  contested: ne ha qualcuna lui e qualcuna altri; blocked: non ne ha e qualcun altro sì.
export type GroupProspect = 'complete' | 'oneAway' | 'open' | 'contested' | 'blocked';

export function groupProspect(state: GameState, ctx: GameContext, me: number, group: string): GroupProspect {
  const list = streets(ctx, group);
  const mine = list.filter((s) => state.ownership[s.id]?.owner === me).length;
  const others = list.filter((s) => state.ownership[s.id] && state.ownership[s.id].owner !== me).length;
  if (mine === list.length) return 'complete';
  if (others === 0) return mine === list.length - 1 ? 'oneAway' : 'open';
  if (mine === 0) return 'blocked';
  return mine === list.length - 1 && others === 0 ? 'oneAway' : 'contested';
}

// Un avversario a cui manca una sola via per chiudere un quartiere.
export interface RivalThreat {
  // l'avversario che sta per completare
  player: number;
  group: string;
  // la via che gli manca e chi ce l'ha adesso (null = ancora in vendita)
  spaceId: string;
  holder: number | null;
  // probabilità che si fermi su quella via nei prossimi turni (0 se non è in vendita)
  odds: number;
  // affitto del quartiere con tre case per via: quanto rischiano gli altri se lo completa
  rentAtStake: number;
}

// Avversari (non compagni di squadra) a cui manca una sola via, ordinati dal più pericoloso.
export function rivalThreats(state: GameState, ctx: GameContext, me: number): RivalThreat[] {
  const out: RivalThreat[] = [];
  const size = ctx.board.spaces.length;
  for (const g of ctx.board.groups) {
    const list = streets(ctx, g.id);
    if (list.length < 2) continue;
    for (const p of state.players) {
      if (!rival(state, me, p.id)) continue;
      const missing = list.filter((s) => state.ownership[s.id]?.owner !== p.id);
      if (missing.length !== 1) continue;
      const sp = missing[0];
      const holder = state.ownership[sp.id]?.owner ?? null;
      const odds = holder === null ? reachOdds(size, p.position, indexOf(ctx, sp.id)) : 0;
      const rentAtStake = list.reduce((sum, s) => sum + (s.rent[3] ?? s.rent[s.rent.length - 1] ?? 0), 0);
      out.push({ player: p.id, group: g.id, spaceId: sp.id, holder, odds, rentAtStake });
    }
  }
  return out.sort((a, b) => b.rentAtStake * (0.3 + b.odds) - a.rentAtStake * (0.3 + a.odds) || a.spaceId.localeCompare(b.spaceId));
}

// Il compagno di squadra a cui questa via completerebbe un quartiere (null se nessuno).
export function teammateNeeding(state: GameState, ctx: GameContext, me: number, spaceId: string): number | null {
  const sp = ctx.board.spaces.find((s) => s.id === spaceId);
  if (!sp || sp.type !== 'property') return null;
  for (const p of state.players) {
    if (p.bankrupt || !sameTeam(state, me, p.id)) continue;
    if (streets(ctx, sp.group).every((s) => s.id === spaceId || state.ownership[s.id]?.owner === p.id)) return p.id;
  }
  return null;
}

// Affitti che il giocatore rischia di pagare nei prossimi turni: per ogni casella degli
// avversari, affitto attuale per probabilità di fermarcisi. "max" è l'affitto singolo più alto.
export function rentExposure(state: GameState, ctx: GameContext, me: number, turns = LOOKAHEAD_TURNS): { expected: number; max: number } {
  const size = ctx.board.spaces.length;
  const pos = state.players[me]?.position ?? 0;
  let expected = 0;
  let max = 0;
  for (const [id, own] of Object.entries(state.ownership)) {
    if (!rival(state, me, own.owner) || own.mortgaged) continue;
    const rent = computeRent(state, ctx, id, 7);
    if (!rent) continue;
    max = Math.max(max, rent);
    expected += rent * reachOdds(size, pos, indexOf(ctx, id), turns);
  }
  return { expected: Math.round(expected), max };
}

// Quanto rende in più un quartiere completo a ogni casa aggiunta, per foulbuck speso
// (serve al costruttore per scegliere dove investire).
export function buildReturn(space: PropertySpace, houses: number): number {
  const next = space.rent[houses + 1];
  if (next === undefined || !space.housePrice) return 0;
  return (next - space.rent[houses]) / space.housePrice;
}

// Quartieri completi del giocatore su cui si può ancora costruire.
export function developableGroups(state: GameState, ctx: GameContext, me: number): string[] {
  return ctx.board.groups
    .filter((g) => ownsWholeGroup(state, ctx, me, g.id))
    .filter((g) => streets(ctx, g.id).some((s) => (state.ownership[s.id]?.houses ?? 0) < 5 && !state.ownership[s.id]?.mortgaged))
    .map((g) => g.id);
}

// Prezzo della prossima casa più economica sui quartieri completi (0 se non ce ne sono).
export function nextHouseCost(state: GameState, ctx: GameContext, me: number): number {
  let best = 0;
  for (const g of developableGroups(state, ctx, me)) {
    const price = streets(ctx, g)[0]?.housePrice ?? 0;
    if (price && (!best || price < best)) best = price;
  }
  return best;
}

// Soldi che servono per portare a 3 case per via il quartiere completo più economico da
// sviluppare (lì l'affitto fa il salto più grande). Se sono tutti già a 3 o più, il prezzo della
// prossima casa. 0 se non ha quartieri da sviluppare.
export function developmentBudget(state: GameState, ctx: GameContext, me: number): number {
  let best = 0;
  for (const g of developableGroups(state, ctx, me)) {
    const list = streets(ctx, g);
    const need = list.reduce((sum, s) => sum + Math.max(0, 3 - (state.ownership[s.id]?.houses ?? 0)) * s.housePrice, 0);
    if (need && (!best || need < best)) best = need;
  }
  return best || nextHouseCost(state, ctx, me);
}
