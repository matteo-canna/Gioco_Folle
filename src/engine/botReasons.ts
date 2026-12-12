// Motivazioni strutturate per le reazioni dei personaggi e per i fumetti dei computer.
// Il motore dà solo codici e parametri: battute, traduzioni e animazioni le sceglie l'interfaccia.
// Durante un'asta non si dice nulla sulle offerte del computer, per non svelarne la strategia.
import { actingPlayer, netWorth, ownsWholeGroup, sameTeam, type Action } from './rules';
import { groupProspect, teammateNeeding } from './botPlan';
import type { GameContext, GameState } from './state';
import type { PropertySpace } from './types';

export const REASON_CODES = [
  // quartiere appena completato (dopo l'azione)
  'groupCompleted',
  // il computer compra (o chiede) la via che gli completa il quartiere
  'completesGroup',
  // il computer compra la via che chiuderebbe il quartiere di un avversario
  'blocksRival',
  // qualcuno ha preso la via che serviva a un altro per completare il quartiere
  'rivalry',
  'tradeProposed',
  'tradeAccepted',
  'tradeRejected',
  'counterOffer',
  // il computer tiene i soldi da parte (rifiuta un acquisto, vende per pagare)
  'protectsCash',
  // il computer costruisce secondo il suo piano
  'buildPlan',
  // il computer lascia o passa una via al compagno di squadra
  'helpsTeammate',
  // affitto pagato di almeno BIG_RENT
  'bigRent',
  // qualcuno passa in testa per patrimonio
  'overtaken',
  'auctionWon',
  'bankrupt',
  'victory',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

// Una motivazione: chi la vive ("player"), l'eventuale altro giocatore e cosa c'entra.
export interface BotReason {
  code: ReasonCode;
  player: number;
  other?: number;
  group?: string;
  spaceId?: string;
  amount?: number;
}

// Da quanto un affitto conta come "grande".
export const BIG_RENT = 150;

function space(ctx: GameContext, id: string) {
  return ctx.board.spaces.find((s) => s.id === id);
}

function streets(ctx: GameContext, group: string): PropertySpace[] {
  return ctx.board.spaces.filter((s): s is PropertySpace => s.type === 'property' && s.group === group);
}

// Il quartiere che "spaceId" completerebbe per "player" (null se nessuno).
function completedBy(state: GameState, ctx: GameContext, player: number, spaceId: string): string | null {
  const sp = space(ctx, spaceId);
  if (!sp || sp.type !== 'property') return null;
  return streets(ctx, sp.group).every((s) => s.id === spaceId || state.ownership[s.id]?.owner === player) ? sp.group : null;
}

// L'avversario a cui "spaceId" chiuderebbe un quartiere.
function rivalFor(state: GameState, ctx: GameContext, me: number, spaceId: string): number | null {
  for (const p of state.players) {
    if (p.id === me || p.bankrupt || sameTeam(state, me, p.id)) continue;
    if (completedBy(state, ctx, p.id, spaceId)) return p.id;
  }
  return null;
}

// Perché il computer sceglie questa azione, calcolato sullo stato prima dell'azione.
// Restituisce [] per le mosse d'asta (bid, secretBid, pass): non si svela il tetto del computer.
export function explainBotAction(state: GameState, action: Action, ctx: GameContext): BotReason[] {
  if (state.phase === 'auction' || action.type === 'bid' || action.type === 'secretBid' || action.type === 'pass') return [];
  const me = actingPlayer(state);
  const out: BotReason[] = [];
  switch (action.type) {
    case 'buy': {
      const id = ctx.board.spaces[state.players[me].position]?.id;
      if (!id) break;
      const group = completedBy(state, ctx, me, id);
      if (group) out.push({ code: 'completesGroup', player: me, group, spaceId: id });
      const rival = rivalFor(state, ctx, me, id);
      if (rival !== null) out.push({ code: 'blocksRival', player: me, other: rival, spaceId: id });
      break;
    }
    case 'decline': {
      const id = ctx.board.spaces[state.players[me].position]?.id;
      if (!id) break;
      const mate = teammateNeeding(state, ctx, me, id);
      out.push(mate !== null ? { code: 'helpsTeammate', player: me, other: mate, spaceId: id } : { code: 'protectsCash', player: me, spaceId: id });
      break;
    }
    case 'build': {
      const sp = space(ctx, action.spaceId);
      if (sp?.type === 'property') out.push({ code: 'buildPlan', player: me, group: sp.group, spaceId: sp.id });
      break;
    }
    case 'sell':
    case 'mortgage':
      if (state.players[me].money < 0) out.push({ code: 'protectsCash', player: me, spaceId: action.spaceId });
      break;
    case 'proposeTrade': {
      const to = action.offer.to;
      const group = action.offer.get.spaces.map((id) => completedBy(state, ctx, me, id)).find((g) => g) ?? undefined;
      if (sameTeam(state, me, to)) out.push({ code: 'helpsTeammate', player: me, other: to });
      out.push({ code: 'tradeProposed', player: me, other: to, ...(group ? { group } : {}) });
      break;
    }
    case 'acceptTrade':
      if (state.trade) out.push({ code: 'tradeAccepted', player: me, other: state.trade.from });
      break;
    case 'rejectTrade':
      if (state.trade) out.push({ code: 'tradeRejected', player: me, other: state.trade.from });
      break;
    case 'counterTrade':
      if (state.trade) out.push({ code: 'counterOffer', player: me, other: state.trade.from });
      break;
  }
  return out;
}

function leader(state: GameState, ctx: GameContext): number | null {
  let best: number | null = null;
  let bestWorth = -Infinity;
  for (const p of state.players) {
    if (p.bankrupt) continue;
    const w = netWorth(state, ctx, p.id);
    // a pari patrimonio resta in testa chi viene prima: niente sorpassi finti
    if (w > bestWorth) {
      best = p.id;
      bestWorth = w;
    }
  }
  return best;
}

// Cosa è successo con questa azione, per far reagire i personaggi (persone e computer).
// Confronta lo stato prima e dopo: non estrae numeri a caso e non cambia gli stati.
export function reactionReasons(before: GameState, after: GameState, action: Action, ctx: GameContext): BotReason[] {
  const out: BotReason[] = [];
  // quartieri completati
  for (const g of ctx.board.groups) {
    for (const p of after.players) {
      if (p.bankrupt) continue;
      if (ownsWholeGroup(after, ctx, p.id, g.id) && !ownsWholeGroup(before, ctx, p.id, g.id)) out.push({ code: 'groupCompleted', player: p.id, group: g.id });
    }
  }
  // rivalità: la via che mancava a qualcuno ora è di un avversario
  for (const p of before.players) {
    if (p.bankrupt) continue;
    for (const g of ctx.board.groups) {
      if (groupProspect(before, ctx, p.id, g.id) !== 'oneAway') continue;
      const missing = streets(ctx, g.id).find((s) => before.ownership[s.id]?.owner !== p.id);
      if (!missing || before.ownership[missing.id]) continue;
      const taker = after.ownership[missing.id]?.owner;
      if (taker !== undefined && taker !== p.id && !sameTeam(after, p.id, taker)) out.push({ code: 'rivalry', player: p.id, other: taker, spaceId: missing.id, group: g.id });
    }
  }
  // trattative
  const t = before.trade;
  if (t && action.type === 'rejectTrade') out.push({ code: 'tradeRejected', player: t.from, other: t.to });
  if (t && action.type === 'acceptTrade') out.push({ code: 'tradeAccepted', player: t.from, other: t.to });
  if (t && action.type === 'counterTrade') out.push({ code: 'counterOffer', player: t.from, other: t.to });
  // grandi affitti (dalle statistiche del motore)
  const payer = after.players.find((p) => (after.stats?.[p.id]?.rentPaid ?? 0) - (before.stats?.[p.id]?.rentPaid ?? 0) >= BIG_RENT);
  if (payer) {
    const amount = (after.stats[payer.id]?.rentPaid ?? 0) - (before.stats?.[payer.id]?.rentPaid ?? 0);
    const receiver = after.players.find((p) => p.id !== payer.id && (after.stats?.[p.id]?.rentReceived ?? 0) > (before.stats?.[p.id]?.rentReceived ?? 0));
    out.push({ code: 'bigRent', player: payer.id, amount, ...(receiver ? { other: receiver.id } : {}) });
  }
  // asta conclusa
  const a = before.auction;
  if (a && (!after.auction || after.auction.spaceId !== a.spaceId)) {
    const owner = after.ownership[a.spaceId]?.owner;
    if (owner !== undefined && before.ownership[a.spaceId]?.owner !== owner) {
      const paid = before.players[owner].money - after.players[owner].money;
      out.push({ code: 'auctionWon', player: owner, spaceId: a.spaceId, ...(paid > 0 ? { amount: paid } : {}) });
    }
  }
  // sorpasso in testa
  const lb = leader(before, ctx);
  const la = leader(after, ctx);
  if (lb !== null && la !== null && lb !== la) out.push({ code: 'overtaken', player: la, other: lb });
  // fallimenti e vittoria
  for (const p of after.players) if (p.bankrupt && !before.players[p.id]?.bankrupt) out.push({ code: 'bankrupt', player: p.id });
  if (after.phase === 'gameOver' && before.phase !== 'gameOver' && after.winner !== null) out.push({ code: 'victory', player: after.winner });
  return out;
}
