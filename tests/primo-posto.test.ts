// Ciclo 3 (L11): regole facoltative provate contro il vantaggio del primo posto (solo con i progetti).
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, fairShareLeft, payProjectDividends, SEAT_BONUS, seatBonusFor, type GameContext } from '../src/engine';
import { checkBeats } from '../src/analysis/invariants';

const lago: GameContext = { board: boardChoice('lago').data, cards };

describe('regole contro il vantaggio del primo posto', () => {
  it('bonus di posto raddoppiato solo con i progetti', () => {
    expect(seatBonusFor({}, SEAT_BONUS)).toBe(SEAT_BONUS);
    expect(seatBonusFor({ projects: false }, SEAT_BONUS)).toBe(SEAT_BONUS);
    expect(seatBonusFor({ projects: true }, SEAT_BONUS)).toBe(2 * SEAT_BONUS);
    expect(seatBonusFor({ projects: true }, 0)).toBe(0);
    const s = createGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], lago, { projects: true, seatBonus: seatBonusFor({ projects: true }, SEAT_BONUS) }, 1);
    expect(s.players.map((p) => p.money - s.players[0].money)).toEqual([0, 60, 120, 180]);
  });

  it('dividendi dal giro N: prima niente, poi come sempre', () => {
    const s = createGame([{ name: 'A' }, { name: 'B' }], lago, { seatBonus: 0, projects: true, projectDividendFrom: 3 }, 7);
    const p = s.projects!['lago-mercato'];
    p.stage = 1;
    p.contributors = { 0: 180 };
    s.round = 2;
    expect(payProjectDividends(s)).toEqual({});
    s.round = 3;
    expect(payProjectDividends(s)).toEqual({ 0: 20 });
    // senza la regola si paga da subito
    const t = createGame([{ name: 'A' }, { name: 'B' }], lago, { seatBonus: 0, projects: true }, 7);
    Object.assign(t.projects!['lago-mercato'], { stage: 1, contributors: { 0: 180 } });
    t.round = 2;
    expect(payProjectDividends(t)).toEqual({ 0: 20 });
  });

  it('parte equa per due giri', () => {
    const s = createGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], lago, { seatBonus: 0, projects: true, projectFairRounds: 2 }, 7);
    const later = structuredClone(s);
    later.round = 2;
    expect(fairShareLeft(later, lago, 'lago-mercato', 0)).toBe(45);
    later.round = 3;
    later.current = 0;
    expect(fairShareLeft(later, lago, 'lago-mercato', 0)).toBe(Infinity);
  });

  it('con le regole nuove le battute tornano con lo stato', () => {
    const ctx: GameContext = { board: boardChoice('alpi').data, cards };
    let s = createGame(['A', 'B', 'C'].map((name) => ({ name, isBot: true, bot: { level: 'normale' as const, style: 'equilibrato' as const } })), ctx, { projects: true, chains: true, projectDividendFrom: 3, projectFairRounds: 2, maxRounds: 15 }, 11);
    for (let i = 1; s.phase !== 'gameOver' && i < 3000; i++) {
      const a = chooseBotAction(s, ctx);
      const next = applyAction(s, a, ctx);
      expect(checkBeats(s, next, a, ctx, i)).toEqual([]);
      s = next;
    }
    expect(s.phase).toBe('gameOver');
  });
});
