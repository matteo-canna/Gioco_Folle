import { GAME_PACE_SCALE } from '../src/contracts/cycle3';
// Ritmo della partita (ciclo 3, L3): tempi delle battute, pause dei computer e momento da inquadrare.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { actingPlayer, applyAction, chooseBotAction, createGame, type GameContext, type GameState } from '../src/engine';
import { describeStep, type Beat } from '../src/engine/beats';
import { FRAME_MS, MAX_THINK_MS, SERIES_MS, decisionKind, focusOf, paceStep, thinkTime } from '../src/engine/pace';
import type { PaceOptions } from '../src/contracts/cycle3';
import { ctxWith, newGame, own } from './helpers';

// Turni dei computer con una persona al tavolo (posto 0, che qui gioca senza pause come farebbe
// una persona veloce): durata = pause dei computer + battute delle loro mosse, fino al cambio di turno.
function botTurns(players: number, games: number, opts: PaceOptions): { turns: number[]; maxGap: number } {
  const turns: number[] = [];
  let maxGap = 0;
  for (let g = 0; g < games; g++) {
    const ctx: GameContext = { board: boardChoice(['lago', 'alpi', 'venti'][g % 3]).data, cards };
    let s: GameState = createGame(
      Array.from({ length: players }, (_, i) => ({ name: `C${i}`, isBot: i > 0 || !!opts.onlyBots, bot: { level: 'normale' as const, style: 'equilibrato' as const } })),
      ctx,
      { maxRounds: 30, ...(g % 2 ? { projects: true, chains: true } : {}) },
      77 + g,
    );
    let turn = 0;
    let cur = s.current;
    for (let k = 0; s.phase !== 'gameOver' && k < 20_000; k++) {
      const a = chooseBotAction(s, ctx);
      const actor = actingPlayer(s);
      const next = applyAction(s, a, ctx);
      const p = paceStep(describeStep(s, next, a, ctx), opts, thinkTime(s, a, opts, ctx));
      // attesa morta: tempo senza nessuna battuta in movimento (pausa iniziale e buchi tra battute)
      let end = p.think;
      maxGap = Math.max(maxGap, p.think);
      for (const pb of p.beats) {
        maxGap = Math.max(maxGap, pb.at - end);
        end = Math.max(end, pb.at + pb.ms);
      }
      if (s.players[actor].isBot) turn += p.total;
      if (next.current !== cur || next.phase === 'gameOver') {
        if (s.players[cur].isBot) turns.push(turn);
        turn = 0;
        cur = next.current;
      }
      s = next;
    }
  }
  return { turns, maxGap };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('ritmo: durata dei turni dei computer', () => {
  for (const players of [2, 4, 8]) {
    it(`${players} giocatori: turni e pause rientrano nei limiti alla nuova velocità normale`, () => {
      const { turns, maxGap } = botTurns(players, 12, { speed: 'normale' });
      const avg = mean(turns);
      expect(avg * GAME_PACE_SCALE).toBeGreaterThanOrEqual(1500);
      expect(avg * GAME_PACE_SCALE).toBeLessThanOrEqual(4000);
      expect(maxGap * GAME_PACE_SCALE).toBeLessThan(6000);
      // in tempo vero, qualunque sia la scala: con la scala 0,5 di prima erano oltre 7 secondi in due
      expect(avg).toBeLessThan(5600);
      // con soli computer al tavolo tutto si accorcia
      const bots = botTurns(players, 3, { speed: 'normale', onlyBots: true });
      expect(mean(bots.turns)).toBeLessThan(avg);
    }, 60_000);
  }
});

function roll(): { beats: Beat[]; s: GameState; next: GameState } {
  const ctx = ctxWith(2, 4);
  const s = newGame();
  own(s, 'borgo-1', 1);
  const next = applyAction(s, { type: 'roll' }, ctx);
  return { beats: describeStep(s, next, { type: 'roll' }, ctx), s, next };
}

describe('ritmo: velocità e movimento ridotto', () => {
  it('normale: battute in fila, la pedina parte mentre i dadi si fermano', () => {
    const { beats } = roll();
    const p = paceStep(beats, { speed: 'normale' });
    expect(p.beats.map((b) => b.beat.type)).toEqual(beats.map((b) => b.type));
    expect(p.beats[1].at).toBeLessThan(p.beats[0].at + p.beats[0].ms);
    expect(p.beats[1].at).toBeGreaterThan(p.beats[0].at);
    expect(p.total).toBe(Math.max(...p.beats.map((b) => b.at + b.ms)));
    expect(p.beats.every((b) => !b.skipped)).toBe(true);
    expect(p.beats[0].ms).toBe(Math.round(beats[0].ms.normal / GAME_PACE_SCALE));
  });

  it('lenta dura di più, veloce salta le battute piccole, istantanea raggruppa', () => {
    const { beats } = roll();
    const slow = paceStep(beats, { speed: 'lenta' });
    const normal = paceStep(beats, { speed: 'normale' });
    const fast = paceStep(beats, { speed: 'veloce' });
    const instant = paceStep(beats, { speed: 'istantanea' });
    expect(slow.total).toBeGreaterThan(normal.total);
    expect(fast.total).toBeLessThan(normal.total);
    for (const pb of fast.beats) expect(pb.skipped).toBe(pb.beat.weight === 'small');
    expect(instant.beats.every((b) => b.ms === 0)).toBe(true);
    const groups = new Set(instant.beats.map((b) => b.group)).size;
    expect(groups).toBeLessThan(beats.length);
    expect(instant.total).toBe(groups * FRAME_MS);
  });

  it('movimento ridotto: più corto ma con tutte le battute', () => {
    const { beats } = roll();
    const normal = paceStep(beats, { speed: 'normale' });
    const reduced = paceStep(beats, { speed: 'normale', reducedMotion: true });
    expect(reduced.beats.map((b) => b.beat.id)).toEqual(normal.beats.map((b) => b.beat.id));
    expect(reduced.beats.every((b) => !b.skipped && b.ms > 0)).toBe(true);
    expect(reduced.total).toBeLessThan(normal.total);
  });

  it('non dipende da nient\'altro: stesse battute, stessi tempi', () => {
    const { beats } = roll();
    expect(paceStep(beats, { speed: 'normale' }, 300)).toEqual(paceStep(structuredClone(beats), { speed: 'normale' }, 300));
  });

  it('momento importante: si inquadra il quartiere completato prima di un pagamento grande', () => {
    const b = (type: Beat['type'], weight: Beat['weight']): Beat => ({ id: `1:${type}`, type, weight, players: [0], spaces: [], ms: { normal: 100, fast: 50, instant: 0 } });
    expect(focusOf([b('dice', 'normal'), b('payment', 'big'), b('groupComplete', 'big')])).toBe(2);
    expect(focusOf([b('dice', 'normal'), b('payment', 'big')])).toBe(1);
    expect(focusOf([b('dice', 'normal')])).toBeNull();
  });
});

describe('ritmo: pause dei computer', () => {
  it('le persone e i replay non aspettano; i computer pensano di più sulle scelte difficili', () => {
    const s = newGame();
    expect(thinkTime(s, { type: 'roll' }, { speed: 'normale' })).toBe(0);
    s.players[0].isBot = true;
    const rollMs = thinkTime(s, { type: 'roll' }, { speed: 'normale' });
    const tradeMs = thinkTime(s, { type: 'proposeTrade', offer: { to: 1, give: { money: 100, spaces: ['borgo-1'] }, get: { money: 0, spaces: ['borgo-2', 'borgo-3'] } } }, { speed: 'normale' });
    expect(rollMs).toBeGreaterThan(0);
    expect(tradeMs).toBeGreaterThan(rollMs);
    expect(tradeMs).toBeLessThanOrEqual(MAX_THINK_MS);
    expect(thinkTime(s, { type: 'roll' }, { speed: 'normale', replay: true })).toBe(0);
    expect(thinkTime(s, { type: 'roll' }, { speed: 'istantanea' })).toBe(0);
    expect(thinkTime(s, { type: 'roll' }, { speed: 'veloce' })).toBeLessThan(rollMs);
    expect(decisionKind(s, { type: 'bid', amount: 20 })).toBe('auction');
  });

  it('seconda casa di fila: pausa breve', () => {
    const ctx = ctxWith();
    let s = newGame();
    s.players[0].isBot = true;
    for (const id of ['borgo-1', 'borgo-2', 'borgo-3']) own(s, id, 0);
    s.phase = 'endTurn';
    const first = thinkTime(s, { type: 'build', spaceId: 'borgo-1' }, { speed: 'normale' });
    s = applyAction(s, { type: 'build', spaceId: 'borgo-1' }, ctx);
    expect(thinkTime(s, { type: 'build', spaceId: 'borgo-2' }, { speed: 'normale' })).toBe(Math.round(SERIES_MS / GAME_PACE_SCALE));
    expect(first).toBeGreaterThan(SERIES_MS);
  });
});
