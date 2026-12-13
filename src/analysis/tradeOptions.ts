// Alternative a confronto per gli scambi (C7): partendo dalla proposta del banchiere (fairTrade) e
// dalle proposte che i caratteri dei computer saprebbero fare (tradeCandidates), restituisce fino a
// tre scambi legali e diversi tra loro, con i numeri prima e dopo per entrambe le parti.
// Calcolo locale: nessuna strategia privata viene inviata ad altri dispositivi, e si usano solo
// dati pubblici (soldi, proprietà, case, ipoteche).
import { applyAction, botKnobs, completeGroups, computeRent, fairTrade, netWorth, recentlyRejected, rentExposure, tradeCandidates, tradeKey, tradeVerdict, unmortgageCost, type BotProfile, type GameContext, type GameState, type TradeOffer, type TradeSide } from '../engine';
import type { TradeAlternative, TradeSideMetrics } from '../contracts/cycle2';
import { forecastKey } from './forecast';

export const MAX_ALTERNATIVES = 3;
// Caratteri da cui si prendono le idee di scambio, in ordine.
const IDEAS: BotProfile[] = [
  { level: 'difficile', style: 'equilibrato' },
  { level: 'difficile', style: 'mercante' },
  { level: 'difficile', style: 'collezionista' },
  { level: 'normale', style: 'costruttore' },
];

type Offer = Omit<TradeOffer, 'from'>;

function metrics(s: GameState, ctx: GameContext, id: number): TradeSideMetrics {
  const p = s.players[id];
  const size = ctx.board.spaces.length || 40;
  const rivals = s.players.filter((q) => q.id !== id && !q.bankrupt).length;
  let expectedRent = 0;
  let redeemCost = 0;
  for (const [space, o] of Object.entries(s.ownership)) {
    if (o.owner !== id) continue;
    const sp = ctx.board.spaces.find((x) => x.id === space);
    if (o.mortgaged) {
      redeemCost += sp && 'mortgage' in sp ? unmortgageCost(sp.mortgage) : 0;
      continue;
    }
    // ogni avversario si ferma su una data casella circa una volta ogni "size" turni
    expectedRent += (computeRent(s, ctx, space, 7) * rivals) / size;
  }
  return {
    cash: p.money,
    worth: p.bankrupt ? 0 : netWorth(s, ctx, id),
    redeemCost,
    expectedRent: Math.round(expectedRent),
    groups: p.bankrupt ? 0 : completeGroups(s, ctx, id),
    risk: rentExposure(s, ctx, id).expected,
  };
}

// Utilità per una parte: patrimonio, rendita attesa, quartieri, rischio e ipoteche.
function utility(b: TradeSideMetrics, a: TradeSideMetrics): number {
  return (a.worth - b.worth) * 0.5 + (a.expectedRent - b.expectedRent) * 12 + (a.groups - b.groups) * 250 - (a.risk - b.risk) * 1.5 - (a.redeemCost - b.redeemCost) * 0.3;
}

function sameSide(a: TradeSide, b: TradeSide): boolean {
  return a.money === b.money && [...a.spaces].sort().join() === [...b.spaces].sort().join() && (a.jailCards ?? 0) === (b.jailCards ?? 0);
}

function variants(o: Offer): Offer[] {
  const out: Offer[] = [o];
  const round10 = (n: number) => Math.max(0, Math.round(n / 10) * 10);
  if (o.give.money > 0 && o.get.spaces.length) {
    out.push({ ...o, give: { ...o.give, money: round10(o.give.money * 0.85) } });
    out.push({ ...o, give: { ...o.give, money: round10(o.give.money * 1.15) } });
  }
  if (!o.give.money && !o.get.money && o.give.spaces.length && o.get.spaces.length) {
    out.push({ ...o, give: { ...o.give, money: 50 } });
    out.push({ ...o, get: { ...o.get, money: 50 } });
  }
  return out;
}

// Prova lo scambio su una copia: null se non è legale (proposta o accettazione rifiutate).
function simulate(base: GameState, ctx: GameContext, from: number, offer: Offer): GameState | null {
  try {
    const s = structuredClone(base);
    s.current = from;
    if (s.phase !== 'roll' && s.phase !== 'endTurn') s.phase = 'endTurn';
    s.trade = null;
    const proposed = applyAction(s, { type: 'proposeTrade', offer }, { board: ctx.board, cards: ctx.cards, rng: () => 0.5 });
    let after = applyAction(proposed, { type: 'acceptTrade' }, { board: ctx.board, cards: ctx.cards, rng: () => 0.5 });
    // ipoteche ricevute con la regola del riscatto: si tengono ipotecate (scelta più prudente)
    let guard = 0;
    while (after.phase === 'mortgageChoice' && after.pendingMortgages?.length && guard++ < 20) {
      after = applyAction(after, { type: 'chooseMortgage', spaceId: after.pendingMortgages[0].spaceId, redeem: false }, { board: ctx.board, cards: ctx.cards, rng: () => 0.5 });
    }
    return after;
  } catch {
    return null;
  }
}

export interface TradeOptionsInput {
  // limita le alternative a questo destinatario
  to?: number;
  max?: number;
}

// Fino a tre alternative legali e distinte per "from", ordinate per utilità reciproca.
export function tradeAlternatives(state: GameState, ctx: GameContext, from: number, opts: TradeOptionsInput = {}): TradeAlternative[] {
  const me = state.players[from];
  if (!me || me.bankrupt || state.phase === 'gameOver' || state.trade) return [];
  const base = structuredClone(state);
  base.current = from;
  const ideas: Offer[] = [];
  const banker = fairTrade(state, ctx, from);
  if (banker) ideas.push(banker);
  for (const profile of IDEAS) {
    const view = structuredClone(base);
    view.players[from] = { ...view.players[from], bot: profile };
    ideas.push(...tradeCandidates(view, ctx, botKnobs(profile)));
  }
  const seen = new Set<string>();
  const out: TradeAlternative[] = [];
  const key = forecastKey(state, from);
  for (const idea of ideas.flatMap(variants)) {
    if (opts.to !== undefined && idea.to !== opts.to) continue;
    const target = state.players[idea.to];
    if (!target || target.bankrupt || idea.to === from) continue;
    // il banchiere di turno è fuori dagli scambi (è fallito); niente proposte già respinte
    if (recentlyRejected(state, from, idea)) continue;
    const k = `${idea.to}|${tradeKey(idea)}|${idea.give.money}|${idea.get.money}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const after = simulate(base, ctx, from, idea);
    if (!after) continue;
    const fb = metrics(state, ctx, from);
    const fa = metrics(after, ctx, from);
    const tb = metrics(state, ctx, idea.to);
    const ta = metrics(after, ctx, idea.to);
    const uf = utility(fb, fa);
    const ut = utility(tb, ta);
    const mutual = Math.round(Math.min(uf, ut) + 0.25 * (uf + ut));
    const verdict = tradeVerdict(state, ctx, { ...idea, from });
    out.push({ offer: { to: idea.to, give: structuredClone(idea.give), get: structuredClone(idea.get) }, from: { before: fb, after: fa }, to: { before: tb, after: ta }, mutual, verdict, key });
  }
  out.sort((a, b) => (a.verdict === b.verdict ? 0 : a.verdict === 'fair' ? -1 : 1) || b.mutual - a.mutual || a.offer.to - b.offer.to);
  // distinte: stesse caselle con soldi diversi contano una volta sola (resta la migliore); niente
  // coppie inverse (A dà a B quello che B dà ad A: un ciclo)
  const picked: TradeAlternative[] = [];
  for (const alt of out) {
    const spacesKey = `${alt.offer.to}|${[...alt.offer.give.spaces].sort()}|${[...alt.offer.get.spaces].sort()}`;
    if (picked.some((p) => `${p.offer.to}|${[...p.offer.give.spaces].sort()}|${[...p.offer.get.spaces].sort()}` === spacesKey)) continue;
    if (picked.some((p) => p.offer.to === alt.offer.to && sameSide(p.offer.give, alt.offer.get) && sameSide(p.offer.get, alt.offer.give))) continue;
    picked.push(alt);
    if (picked.length >= Math.min(MAX_ALTERNATIVES, opts.max ?? MAX_ALTERNATIVES)) break;
  }
  return picked;
}

// Una bozza è superata quando lo stato è cambiato da quando è stata calcolata.
export function isAlternativeStale(alt: TradeAlternative, state: GameState, from: number): boolean {
  return alt.key !== forecastKey(state, from);
}
