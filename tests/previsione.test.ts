// C5: previsione economica.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, createGame, type GameContext } from '../src/engine';
import { forecast, forecastKey, isForecastStale } from '../src/analysis/forecast';
import { calibrate } from '../scripts/lib/calibrazione';

const ctx: GameContext = { board: boardChoice('lago').data, cards };
const game = () => createGame(['Anna', 'Bruno', 'Carla'], ctx, { seatBonus: 0, chains: true, projects: true }, 9);

describe('previsione economica', () => {
  it('stesso stato e stesso seme: stessa previsione; bande ordinate', () => {
    const s = game();
    const a = forecast(s, ctx, 0);
    expect(forecast(s, ctx, 0)).toEqual(a);
    expect(a.bands.map((b) => b.rounds)).toEqual([1, 3]);
    for (const b of a.bands) {
      expect(b.p10).toBeLessThanOrEqual(b.p50);
      expect(b.p50).toBeLessThanOrEqual(b.p90);
      expect(b.deficit).toBeGreaterThanOrEqual(0);
      expect(b.deficit).toBeLessThanOrEqual(1);
    }
  });

  it('non legge dati privati: ordine dei mazzi, stato del generatore e obiettivi segreti non contano', () => {
    const s = game();
    const a = forecast(s, ctx, 1);
    const t = structuredClone(s);
    t.decks.sorte.reverse();
    t.decks.quartiere.reverse();
    t.rngState = 12345;
    t.secretGoals = [{ id: 'cash2000' }, { id: 'group1' }, { id: 'props7' }] as never;
    expect(forecast(t, ctx, 1)).toEqual(a);
  });

  it('una previsione diventa vecchia appena lo stato cambia', () => {
    const s = game();
    const f = forecast(s, ctx, 0);
    expect(isForecastStale(f, s)).toBe(false);
    const next = applyAction(s, { type: 'roll' }, ctx);
    expect(isForecastStale(f, next)).toBe(true);
    expect(forecastKey(next, 0)).not.toBe(f.key);
  });

  it('separa importi certi (catene senza condizioni) dalle stime; deficit alto con pochi soldi davanti a un quartiere con case', () => {
    const s = game();
    s.chains!.scheduled.push({ chainId: 'lago-foto-turisti', option: 'a', player: 0, dueRound: 2, amount: 140 });
    s.chains!.scheduled.push({ chainId: 'lago-multa-barche', option: 'a', player: 0, dueRound: 3, amount: 90, ifOwnsGroupStreet: 'darsena' });
    const f = forecast(s, ctx, 0);
    expect(f.certain).toEqual([{ kind: 'chain', round: 2, amount: 140, ref: 'lago-foto-turisti' }]);
    expect(f.factors.find((x) => x.code === 'chain')?.amount).toBe(140);

    const poor = game();
    poor.players[0].money = 60;
    for (const id of ['lg-darsena-1', 'lg-darsena-2', 'lg-darsena-3']) poor.ownership[id] = { owner: 1, houses: 4, mortgaged: false };
    const p = forecast(poor, ctx, 0);
    expect(p.bands[0].deficit).toBeGreaterThan(0.1);
    expect(p.factors[0].code).toBe('rent');
  });

  it('calibrazione su partite diverse da quelle di taratura (semi dal 501)', () => {
    const c = calibrate(6, 501, 'alpi', 120);
    expect(c.points).toBeGreaterThan(50);
    const inside = c.inside1 / c.points;
    expect(inside).toBeGreaterThan(0.6);
    expect(inside).toBeLessThan(0.97);
  });
});
