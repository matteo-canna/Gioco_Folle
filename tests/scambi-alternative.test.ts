// C7: alternative a confronto per gli scambi.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, createGame, type GameContext, type GameState } from '../src/engine';
import { isAlternativeStale, tradeAlternatives } from '../src/analysis/tradeOptions';

const ctx: GameContext = { board: boardChoice('lago').data, cards };
const own = (s: GameState, id: string, owner: number, mortgaged = false) => (s.ownership[id] = { owner, houses: 0, mortgaged });

function base(rules = {}): GameState {
  const s = createGame(['Anna', 'Bruno', 'Carla'], ctx, { seatBonus: 0, ...rules }, 3);
  // Anna ha due vie della Darsena, Bruno la terza; Bruno ha due Pescatori… e Anna l'altra
  own(s, 'lg-darsena-1', 0);
  own(s, 'lg-darsena-2', 0);
  own(s, 'lg-darsena-3', 1);
  own(s, 'lg-pescatori-1', 1);
  own(s, 'lg-pescatori-2', 0);
  own(s, 'lg-castello-1', 2);
  own(s, 'lg-castello-2', 2);
  own(s, 'lg-castello-3', 0);
  return s;
}

describe('alternative di scambio', () => {
  it('fino a tre alternative legali, distinte, con numeri prima e dopo per le due parti', () => {
    const s = base();
    const alts = tradeAlternatives(s, ctx, 0);
    expect(alts.length).toBeGreaterThan(0);
    expect(alts.length).toBeLessThanOrEqual(3);
    const keys = alts.map((a) => `${a.offer.to}|${a.offer.give.spaces}|${a.offer.get.spaces}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of alts) {
      // legale davvero nel turno di Anna
      expect(() => applyAction(s, { type: 'proposeTrade', offer: a.offer }, ctx)).not.toThrow();
      expect(a.from.before.cash).toBe(s.players[0].money);
      expect(a.from.after.cash).toBe(s.players[0].money - a.offer.give.money + a.offer.get.money);
      expect(a.to.before.groups).toBeGreaterThanOrEqual(0);
      expect(['fair', 'unfair']).toContain(a.verdict);
    }
    // ordinate: prima le giuste, poi per utilità reciproca
    const fair = alts.filter((a) => a.verdict === 'fair');
    expect(alts.slice(0, fair.length)).toEqual(fair);
  });

  it('stesso stato: stesse alternative; stato cambiato: bozza superata', () => {
    const s = base();
    const a = tradeAlternatives(s, ctx, 0);
    expect(tradeAlternatives(s, ctx, 0)).toEqual(a);
    const next = applyAction(s, { type: 'roll' }, ctx);
    expect(isAlternativeStale(a[0], s, 0)).toBe(false);
    expect(isAlternativeStale(a[0], next, 0)).toBe(true);
  });

  it('nessuna alternativa con uno scambio aperto, verso chi è fallito o con il banchiere di turno', () => {
    const s = base({ bankerRole: true });
    s.players[1].bankrupt = true;
    s.banker = 1;
    for (const id of Object.keys(s.ownership)) if (s.ownership[id].owner === 1) delete s.ownership[id];
    expect(tradeAlternatives(s, ctx, 0).every((a) => a.offer.to !== 1)).toBe(true);
    const open = base();
    open.trade = { from: 0, to: 1, give: { money: 10, spaces: [] }, get: { money: 0, spaces: [] } };
    expect(tradeAlternatives(open, ctx, 0)).toEqual([]);
  });

  it('chi è in debito non cede beni; ipoteche: interessi e costo di riscatto nei numeri', () => {
    const s = base({ loans: true });
    s.players[0].loan = 200;
    own(s, 'lg-darsena-3', 1, true);
    const alts = tradeAlternatives(s, ctx, 0);
    const withMortgage = alts.find((a) => a.offer.get.spaces.includes('lg-darsena-3'));
    if (withMortgage) expect(withMortgage.from.after.redeemCost).toBeGreaterThan(withMortgage.from.before.redeemCost);
    const debt = base();
    debt.players[1].money = -50;
    for (const a of tradeAlternatives(debt, ctx, 0)) expect(a.offer.to === 1 && (a.offer.get.spaces.length || a.offer.get.money)).toBeFalsy();
  });

  it('squadre e quote: le alternative restano legali', () => {
    const t = createGame(['Anna', 'Bruno', 'Carla', 'Dario'], ctx, { seatBonus: 0, teams: true, shares: true }, 4);
    own(t, 'lg-darsena-1', 2);
    own(t, 'lg-darsena-2', 2);
    own(t, 'lg-darsena-3', 0);
    for (const a of tradeAlternatives(t, ctx, 0)) expect(() => applyAction(t, { type: 'proposeTrade', offer: a.offer }, ctx)).not.toThrow();
    expect(tradeAlternatives(t, ctx, 0).some((a) => a.offer.to === 2)).toBe(true); // al compagno
  });
});
