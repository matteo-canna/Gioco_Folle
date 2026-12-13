// Ciclo 3 (L11): bonus di posto raddoppiato con i progetti, contro il vantaggio del primo posto.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, SEAT_BONUS, seatBonusFor, type GameContext } from '../src/engine';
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

  it('con il bonus raddoppiato le battute tornano con lo stato', () => {
    const ctx: GameContext = { board: boardChoice('alpi').data, cards };
    let s = createGame(['A', 'B', 'C'].map((name) => ({ name, isBot: true, bot: { level: 'normale' as const, style: 'equilibrato' as const } })), ctx, { projects: true, chains: true, seatBonus: seatBonusFor({ projects: true }, SEAT_BONUS), maxRounds: 15 }, 11);
    for (let i = 1; s.phase !== 'gameOver' && i < 3000; i++) {
      const a = chooseBotAction(s, ctx);
      const next = applyAction(s, a, ctx);
      expect(checkBeats(s, next, a, ctx, i)).toEqual([]);
      s = next;
    }
    expect(s.phase).toBe('gameOver');
  });
});
