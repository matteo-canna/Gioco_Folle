// Ciclo 2 (C17), accanto a invarianti.test.ts: invarianti, riproducibilità, isolamento dei dati nascosti e partite classiche identiche a prima
// del ciclo 2 (C17).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, computeRent, createGame, type Action, type GameContext, type GameState } from '../src/engine';
import { checkInvariants, invariantBase, moneyInPlay, transferIsConserved } from '../src/analysis/invariants';
import { ReplayIndex } from '../src/analysis/replayIndex';
import { publicSnapshot, leaksSecrets } from '../src/net/continuity';
import { goldenHashes, hashText } from '../scripts/lib/impronte';
import { playLabGame, type Anomaly } from '../scripts/lib/laboratorio';

const ctxOf = (id: string): GameContext => ({ board: boardChoice(id).data, cards });

function play(ctx: GameContext, seed: number, rules = {}, players = 4, onStep?: (prev: GameState, next: GameState, a: Action) => void) {
  let s = createGame(Array.from({ length: players }, (_, i) => ({ name: `C${i}`, isBot: true })), ctx, rules, seed);
  const actions: Action[] = [];
  const initial = s;
  while (s.phase !== 'gameOver' && actions.length < 20000) {
    const a = chooseBotAction(s, ctx);
    const next = applyAction(s, a, ctx);
    onStep?.(s, next, a);
    actions.push(a);
    s = next;
  }
  return { initial, final: s, actions };
}

describe('partite classiche identiche a prima del ciclo 2', () => {
  it('le impronte coincidono con quelle di riferimento (aggiornate con i computer del ciclo 5)', () => {
    const expected = JSON.parse(readFileSync(new URL('./fixtures/ciclo2/impronte-classiche.json', import.meta.url), 'utf8'));
    expect(goldenHashes()).toEqual(expected);
  });
});

describe('invarianti dopo ogni mossa', () => {
  for (const city of ['lago', 'alpi', 'venti']) {
    it(`${city}: regole classiche e della campagna`, () => {
      for (const rules of [{}, { projects: true, chains: true, secretGoals: true, loans: true }]) {
        const ctx = ctxOf(city);
        const base = invariantBase(createGame(['a', 'b', 'c'], ctx, rules, 3), ctx);
        const problems: string[] = [];
        play(ctx, 3, rules, 3, (prev, next, a) => {
          problems.push(...checkInvariants(next, ctx, base));
          if (!transferIsConserved(prev, next, a, ctx)) problems.push(`scambio non conservativo`);
        });
        expect(problems).toEqual([]);
      }
    });
  }

  it('il laboratorio non trova anomalie su un campione', () => {
    const anomalies: Anomaly[] = [];
    for (const city of ['lago', 'alpi', 'venti'])
      for (const seed of [1, 2]) playLabGame(seed, city, 4, { projects: true, chains: true }, [
        { level: 'facile', style: 'costruttore' },
        { level: 'normale', style: 'mercante' },
        { level: 'difficile', style: 'prudente' },
        { level: 'normale', style: 'collezionista', plans: false },
      ], anomalies);
    expect(anomalies).toEqual([]);
  });
});

describe('pagamenti fatti una volta sola', () => {
  it("l'affitto passa da chi arriva al padrone, esattamente una volta", () => {
    const ctx = ctxOf('lago');
    let checked = 0;
    play(ctx, 8, {}, 3, (prev, next, a) => {
      if (a.type !== 'roll' || next.phase === 'gameOver') return;
      const who = prev.current;
      const p = next.players[who];
      // arrivo semplice su una casella di un altro (niente carte, tasse o passaggi dal via)
      if (next.players[who].position === prev.players[who].position || p.inJail || next.lastRoll?.[0] === next.lastRoll?.[1]) return;
      const sp = ctx.board.spaces[p.position];
      const own = prev.ownership[sp.id];
      if (!own || own.owner === who || own.mortgaged || p.position < prev.players[who].position) return;
      if (next.log.slice(-4).some((l) => typeof l !== 'string' && (l.k.startsWith('log.draws') || l.k.startsWith('log.event')))) return;
      const rent = computeRent(prev, ctx, sp.id, next.lastRoll![0] + next.lastRoll![1]);
      const paid = prev.players[who].money - next.players[who].money;
      const got = next.players[own.owner].money - prev.players[own.owner].money;
      if (paid !== rent || next.players[who].money < 0) return;
      expect(got).toBe(paid);
      expect(moneyInPlay(next)).toBe(moneyInPlay(prev));
      checked++;
    });
    expect(checked).toBeGreaterThan(3);
  });
});

describe('riproducibilità', () => {
  it('stesso seme e stesse mosse: stessa partita, anche con le regole della campagna', () => {
    for (const rules of [{}, { projects: true, chains: true }]) {
      const ctx = ctxOf('venti');
      const a = play(ctx, 21, rules);
      const b = play(ctx, 21, rules);
      expect(hashText(JSON.stringify(a.final))).toBe(hashText(JSON.stringify(b.final)));
      // rigiocare le mosse registrate dà lo stesso stato
      let s = a.initial;
      for (const x of a.actions) s = applyAction(s, x, ctx);
      expect(s).toEqual(a.final);
    }
  });
});

describe('dati nascosti', () => {
  it('nessun posto riceve gli obiettivi segreti o le offerte chiuse degli altri', () => {
    const ctx = ctxOf('alpi');
    let checked = 0;
    play(ctx, 4, { secretGoals: true, secretAuctions: true }, 3, (_p, next) => {
      for (const seat of [0, 1, 2, null]) {
        expect(leaksSecrets(next, publicSnapshot(next, seat), seat)).toEqual([]);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(100);
  });
});

describe('memoria del replay', () => {
  it('gli stati conservati crescono come mosse / 30, non come le mosse', () => {
    const ctx = ctxOf('lago');
    const g = play(ctx, 2);
    const idx = new ReplayIndex(g, ctx);
    expect(idx.length).toBe(g.actions.length + 1);
    expect(idx.stored).toBeLessThanOrEqual(Math.ceil(g.actions.length / 30) + 1);
    expect(idx.stateAt(idx.length - 1)).toEqual(g.final);
  });
});
