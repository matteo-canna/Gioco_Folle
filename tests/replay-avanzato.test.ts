// C11: replay avanzato (punti di ripristino, ricerca diretta, capitoli, svolte, confronto mosse).
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, readSave, seededRng, type Action, type GameContext, type GameState } from '../src/engine';
import { analyzeMatch, filterMoments, ReplayIndex } from '../src/analysis/match';

const BOARDS = ['lago', 'alpi', 'venti'];

function botGame(seed: number, maxMoves = 260): { initial: GameState; actions: Action[]; states: GameState[]; ctx: GameContext } {
  const id = BOARDS[seed % 3];
  const ctx: GameContext = { board: boardChoice(id).data, cards };
  const players = 2 + (seed % 3);
  const initial = createGame(Array.from({ length: players }, (_, i) => ({ name: `P${i}`, isBot: true })), ctx, { seatBonus: 0, ...(seed % 4 === 0 ? { events: true, chains: true, projects: true } : {}) }, seed);
  const states = [initial];
  const actions: Action[] = [];
  let s = initial;
  while (s.phase !== 'gameOver' && actions.length < maxMoves) {
    const a = chooseBotAction(s, ctx);
    actions.push(a);
    s = applyAction(s, a, ctx);
    states.push(s);
  }
  return { initial, actions, states, ctx };
}

describe('replay avanzato', () => {
  it('ricerca diretta = riproduzione integrale su 100 registri', () => {
    const rng = seededRng(42);
    let checked = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const g = botGame(seed);
      const idx = new ReplayIndex(g, g.ctx, 25);
      expect(idx.length).toBe(g.states.length);
      expect(idx.complete).toBe(true);
      expect(idx.stored).toBeLessThanOrEqual(Math.ceil(g.actions.length / 25) + 1);
      for (let k = 0; k < 4; k++) {
        const i = Math.floor(rng() * g.states.length);
        expect(idx.stateAt(i)).toEqual(g.states[i]);
        checked++;
      }
      expect(idx.stateAt(g.states.length - 1)).toEqual(g.states[g.states.length - 1]);
    }
    expect(checked).toBe(400);
  }, 60_000);

  it('costruito a pezzi (build) è uguale a quello fatto in un colpo solo', async () => {
    for (const seed of [4, 8, 9]) {
      const g = botGame(seed, 900);
      const sync = new ReplayIndex(g, g.ctx);
      // sliceMs 0: lascia respirare la pagina dopo ogni mossa
      const sliced = await ReplayIndex.build(g, g.ctx, undefined, 0);
      expect(sliced.length).toBe(sync.length);
      expect(sliced.complete).toBe(sync.complete);
      expect(sliced.chapters()).toEqual(sync.chapters());
      expect(sliced.stateAt(sync.length - 1)).toEqual(sync.stateAt(sync.length - 1));
    }
  }, 20_000);

  it('capitoli in ordine e contigui, svolte con ragione verificabile e filtri', () => {
    const g = botGame(7, 2000);
    const idx = new ReplayIndex(g, g.ctx);
    const ch = idx.chapters();
    expect(ch[0].id).toBe('apertura');
    expect(ch[ch.length - 1].id).toBe('finale');
    for (let i = 1; i < ch.length; i++) expect(ch[i].fromState).toBe(ch[i - 1].toState);
    expect(ch[ch.length - 1].toState).toBe(idx.length - 1);
    const all = idx.turningPoints();
    expect(all.length).toBeGreaterThan(0);
    for (const t of all) {
      // ragione verificabile: le variazioni sono quelle tra lo stato prima e dopo
      expect(t.worthDelta).toEqual(idx.info(t.state)!.worth.map((w, k) => w - idx.info(t.state - 1)!.worth[k]));
      expect(t.move).toBe(t.state - 1);
    }
    const mine = idx.turningPoints({ player: 1 });
    expect(mine.every((t) => t.players.includes(1))).toBe(true);
    const groups = idx.turningPoints({ types: ['groupCompleted'] });
    expect(groups.every((t) => t.reason.code === 'groupCompleted' && t.reason.group)).toBe(true);
  });

  it('confronto fra due mosse dallo stesso stato', () => {
    const g = botGame(9);
    const idx = new ReplayIndex(g, g.ctx);
    const buy = g.actions.findIndex((a) => a.type === 'buy');
    const cmp = idx.compareMove(buy, { type: 'decline' })!;
    expect(cmp.legal).toBe(true);
    expect(cmp.played).toEqual(idx.info(buy + 1)!.worth);
    expect(idx.compareMove(buy, { type: 'endTurn' })!.legal).toBe(false);
  });

  it('registri troncati o rovinati e salvataggi della versione 1 non bloccano', () => {
    const g = botGame(11, 80);
    const broken = { initial: g.initial, actions: [...g.actions.slice(0, 40), { type: 'build', spaceId: 'nessuna' } as Action, ...g.actions.slice(40)] };
    const idx = new ReplayIndex(broken, g.ctx);
    expect(idx.complete).toBe(false);
    expect(idx.length).toBe(41);
    expect(analyzeMatch(broken, g.ctx).complete).toBe(false);
    const old = structuredClone(g.states[30]) as Partial<GameState>;
    delete old.seed;
    delete old.rngState;
    const file = readSave(old, g.ctx, 5)!;
    const fromOld = new ReplayIndex(file, g.ctx);
    expect(fromOld.length).toBe(1);
    expect(fromOld.chapters()[0].id).toBe('apertura');
  });

  it('i momenti decisivi di #98 restano e si filtrano per persona e tipo', () => {
    const g = botGame(13, 3000);
    const a = analyzeMatch(g, g.ctx);
    expect(a.moments.length).toBeLessThanOrEqual(5);
    const v = filterMoments(a.moments, { types: ['victory'] });
    expect(v.every((m) => m.type === 'victory')).toBe(true);
    expect(filterMoments(a.moments, { player: 0 }).every((m) => m.players.includes(0))).toBe(true);
  });
});
