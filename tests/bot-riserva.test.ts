// Il computer normale non costruisce fino all'ultimo soldo quando in giro ci sono affitti alti.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { chooseBotAction, rentExposure, BUILD_SAFETY, type GameContext, type GameState } from '../src/engine';
import { newGame, own } from './helpers';

const ctx: GameContext = { board, cards, rng: () => 0.5 };

// Anna (0) ha il Borgo completo e deve decidere se costruire; Bruno (1) ha il Mercato con 4 case.
function setup(level: 'facile' | 'normale' | 'difficile', money: number, style: 'equilibrato' | 'costruttore' = 'equilibrato'): GameState {
  const s = newGame();
  for (const id of ['borgo-1', 'borgo-2', 'borgo-3']) own(s, id, 0);
  for (const id of ['mercato-1', 'mercato-2', 'mercato-3']) own(s, id, 1, 4);
  s.players[0].isBot = true;
  s.players[0].bot = { level, style };
  s.players[0].money = money;
  s.players[0].position = 0;
  s.phase = 'endTurn';
  return s;
}

describe('riserva quando si costruisce', () => {
  it('con un affitto da 1000 in giro il normale non scende sotto metà di quell\'affitto', () => {
    const s = setup('normale', 400);
    const max = rentExposure(s, ctx, 0).max;
    expect(max).toBeGreaterThan(800);
    // 400 − 50 per la casa lascerebbe meno di metà dell'affitto più alto
    expect(400 - 50).toBeLessThan(max * BUILD_SAFETY);
    expect(chooseBotAction(s, ctx).type).toBe('endTurn');
  });

  it('con soldi in abbondanza costruisce lo stesso', () => {
    expect(chooseBotAction(setup('normale', 1500), ctx).type).toBe('build');
  });

  it('il facile resta spendaccione', () => {
    expect(chooseBotAction(setup('facile', 300), ctx).type).toBe('build');
  });
});
