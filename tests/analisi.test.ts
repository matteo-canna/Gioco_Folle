// Dati per grafici e replay: andamento per giro e momenti decisivi.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, readSave, type Action, type GameContext, type GameState } from '../src/engine';
import { analyzeMatch, analyzeStates, pickMoments, MAX_MOMENTS, type KeyMoment } from '../src/analysis/match';
import { replayStates } from '../src/ui/replay';
import v1 from './fixtures/salvataggio-v1.json';
import v2 from './fixtures/salvataggio-v2-citta.json';

// contesto senza rng: i dadi vengono dallo stato, come nel gioco e nel replay
const ctx: GameContext = { board, cards };

function botGame(seed: number, maxRounds = 30): { initial: GameState; actions: Action[]; final: GameState } {
  const initial = createGame(['Anna', 'Bruno', 'Carla'].map((name) => ({ name, isBot: true, bot: { level: 'normale' as const, style: 'equilibrato' as const } })), ctx, { maxRounds }, seed);
  const actions: Action[] = [];
  let s = initial;
  while (s.phase !== 'gameOver') {
    const a = chooseBotAction(s, ctx);
    actions.push(a);
    s = applyAction(s, a, ctx);
  }
  return { initial, actions, final: s };
}

describe('analisi della partita', () => {
  it('andamento di contanti e patrimonio per giocatore e per giro', () => {
    const g = botGame(11);
    const r = analyzeMatch(g, ctx);
    expect(r.complete).toBe(true);
    expect(r.moves).toBe(g.actions.length);
    expect(r.players).toBe(3);
    expect(r.series[0].state).toBe(0);
    expect(r.series[0].cash).toEqual(g.initial.players.map((p) => p.money));
    // un punto per giro (più l'ultimo stato)
    const rounds = r.series.map((p) => p.round);
    expect(new Set(rounds.slice(0, -1)).size).toBe(rounds.length - 1);
    const last = r.series[r.series.length - 1];
    expect(last.state).toBe(g.actions.length);
    expect(last.cash).toEqual(g.final.players.map((p) => (p.bankrupt ? 0 : p.money)));
    for (const p of r.series) expect(p.worth).toHaveLength(3);
  });

  it('al massimo cinque momenti, in ordine di mossa, senza doppioni, con la vittoria', () => {
    for (const seed of [3, 7, 11, 19]) {
      const g = botGame(seed);
      const { moments } = analyzeMatch(g, ctx);
      expect(moments.length).toBeLessThanOrEqual(MAX_MOMENTS);
      expect(moments.length).toBeGreaterThan(0);
      expect(moments.map((m) => m.move)).toEqual([...moments.map((m) => m.move)].sort((a, b) => a - b));
      const keys = moments.map((m) => `${m.type}:${m.players.join()}:${m.spaceId ?? m.group ?? ''}`);
      expect(new Set(keys).size).toBe(keys.length);
      expect(moments.some((m) => m.type === 'victory' && m.players[0] === g.final.winner)).toBe(true);
      for (const m of moments) {
        expect(m.move).toBeGreaterThanOrEqual(0);
        expect(m.move).toBeLessThan(g.actions.length);
        expect(m.players.length).toBeGreaterThan(0);
      }
    }
  });

  it('stessi risultati dagli stati del replay, nessuna modifica agli stati', () => {
    const g = botGame(5, 15);
    const file = { version: 2, initial: g.initial, actions: g.actions, state: g.final };
    const before = structuredClone(file);
    const states = replayStates(file, ctx);
    const frozen = structuredClone(states);
    expect(analyzeStates(states, g.actions, ctx)).toEqual(analyzeMatch(file, ctx));
    expect(states).toEqual(frozen);
    expect(file).toEqual(before);
    // ripetibile
    expect(analyzeMatch(file, ctx)).toEqual(analyzeMatch(file, ctx));
  });

  it('replay brevi, vecchi o interrotti', () => {
    const g = botGame(2, 10);
    const empty = analyzeMatch({ initial: g.initial, actions: [] }, ctx);
    expect(empty.series).toHaveLength(1);
    expect(empty.moments).toEqual([]);
    expect(empty.complete).toBe(true);
    // un'azione non più valida a metà: si ferma lì
    const broken = [...g.actions.slice(0, 20), { type: 'buildLandmark', group: 'niente', landmark: 'teatro' } as Action, ...g.actions.slice(20)];
    const cut = analyzeMatch({ initial: g.initial, actions: broken }, ctx);
    expect(cut.complete).toBe(false);
    expect(cut.moves).toBe(20);
    // salvataggi vecchi
    for (const raw of [v1, v2]) {
      const file = readSave(raw, ctx, 1)!;
      const r = analyzeMatch(file, ctx);
      expect(r.series.length).toBeGreaterThan(0);
      expect(r.moments.length).toBeLessThanOrEqual(MAX_MOMENTS);
    }
  });

  it('scelta stabile a parità di importanza', () => {
    const m = (move: number, type: KeyMoment['type'], score: number, players = [0]): KeyMoment => ({ move, round: 1, type, players, score });
    const all = [m(9, 'bigRent', 4), m(3, 'bigRent', 4, [1]), m(5, 'auctionWon', 4), m(1, 'overtake', 4, [0, 1]), m(2, 'overtake', 5, [1, 0]), m(8, 'groupCompleted', 6), m(7, 'bigRent', 4, [2])];
    const picked = pickMoments(all, 10);
    expect(picked).toHaveLength(5);
    // i due sorpassi tra le stesse persone contano una volta (resta il più importante)
    expect(picked.filter((x) => x.type === 'overtake')).toEqual([all[4]]);
    expect(picked.map((x) => x.move)).toEqual([2, 3, 5, 7, 8]);
    expect(pickMoments(all, 2).map((x) => x.move)).toEqual([2, 8]);
  });
});
