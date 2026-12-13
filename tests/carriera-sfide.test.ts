// C9-C10: specializzazioni della carriera e sfide con record personali.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { createGame, emptyStats, type GameContext } from '../src/engine';
import { careerGameKey } from '../src/progression/career';
import { playStyle, recordStyle } from '../src/progression/playStyle';
import { emptySpecs, mergeSpecs, parseSpecs, recordSpecGame, SPEC_NODES, specGameFrom, specViews, suggestedPath, MAX_SPEC_GAMES } from '../src/progression/specializations';
import { challengeArchive, challengeFor, challengeHistory, challengeStage, COMBOS, createChallengeGame, cycleOf, equivalenceKey, localDate, parseChallenges, recordChallenge, emptyChallenges } from '../src/progression/challenges';
import { evaluateStage } from '../src/progression/campaign';
import inCorso from './fixtures/ciclo2/campagna-in-corso.json';
import finita from './fixtures/ciclo2/campagna-finita.json';

const ctx: GameContext = { board: boardChoice('lago').data, cards };

describe('specializzazioni', () => {
  it('tre percorsi da sei nodi con prerequisiti leggibili e premi estetici', () => {
    expect(SPEC_NODES).toHaveLength(18);
    for (const path of ['costruttore', 'negoziatore', 'amministratore']) expect(SPEC_NODES.filter((n) => n.path === path).map((n) => n.tier)).toEqual([1, 2, 3, 4, 5, 6]);
    const ids = new Set(SPEC_NODES.map((n) => n.id));
    for (const n of SPEC_NODES) for (const r of n.requires) expect(ids.has(r)).toBe(true);
  });

  it('contributo verificabile solo da partite finite e non di computer', () => {
    const s = createGame(['Anna', { name: 'Bot', isBot: true }], ctx, { seatBonus: 0 }, 1);
    const stats = { ...emptyStats(), built: 12, trades: 2 };
    expect(specGameFrom({ state: s, ctx, seat: 0, stats })).toEqual({});
    s.phase = 'gameOver';
    s.winner = 0;
    expect(specGameFrom({ state: s, ctx, seat: 0, stats })).toMatchObject({ games: 1, built: 12, trades: 2, wins: 1, noMortgageGames: 1 });
    expect(specGameFrom({ state: s, ctx, seat: 1, stats })).toEqual({});
  });

  it('premi una volta sola, niente doppio premio dopo ripristino o replay, unione idempotente', () => {
    let r = recordSpecGame(undefined, 'k1', { games: 1, built: 10 });
    expect(r.rewards).toEqual(['premio-costruttore-1']);
    const again = recordSpecGame(r.specs, 'k1', { games: 1, built: 10 });
    expect(again.rewards).toEqual([]);
    expect(again.specs).toEqual(r.specs);
    const other = recordSpecGame(undefined, 'k2', { games: 1, built: 5, trades: 1 }).specs;
    const m = mergeSpecs(r.specs, other);
    expect(mergeSpecs(m, other)).toEqual(m);
    expect(mergeSpecs(m, r.specs)).toEqual(m);
    const v = specViews(m);
    expect(v.find((n) => n.id === 'spec-costruttore-1')).toMatchObject({ state: 'done', value: 15 });
    expect(v.find((n) => n.id === 'spec-negoziatore-1')).toMatchObject({ state: 'done', value: 1 });
    expect(v.find((n) => n.id === 'spec-negoziatore-3')!.state).toBe('locked');
    r = { specs: m, rewards: [] };
    expect(parseSpecs(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });

  it('oltre il limite le partite vecchie vanno nei totali del dispositivo senza perdere nulla', () => {
    let s = emptySpecs();
    for (let i = 0; i < MAX_SPEC_GAMES + 5; i++) s = recordSpecGame(s, `g${i}`, { games: 1 }).specs;
    expect(Object.keys(s.games)).toHaveLength(MAX_SPEC_GAMES);
    expect(specViews(s).find((n) => n.id === 'spec-amministratore-1')!.value).toBe(MAX_SPEC_GAMES + 5);
  });

  it('percorso suggerito dallo stile già calcolato; profili d\'esempio leggibili', () => {
    let t = undefined;
    for (let i = 0; i < 3; i++) t = recordStyle(t, { ...emptyStats(), built: 30, bought: 7 }, 100, 2000);
    expect(suggestedPath(playStyle(t))).toBe('costruttore');
    expect(parseSpecs(inCorso.specs).games['11:3:14:420:0:0']).toEqual({ built: 6, groups: 1, games: 1, wins: 1 });
    expect(specViews(parseSpecs(finita.specs)).filter((n) => n.state === 'done').length).toBeGreaterThan(3);
  });

  it('la chiave della partita è quella della carriera', () => {
    const s = createGame(['Anna', 'Bruno'], ctx, {}, 5);
    expect(careerGameKey(s, 0)).toMatch(/^5:/);
  });
});

describe('sfide', () => {
  it('cicli di quattro settimane, cambio di mese e d\'anno, ora legale', () => {
    expect(cycleOf('2024-01-01')).toEqual({ year: 2024, cycle: 1, day: 1, start: '2024-01-01' });
    expect(cycleOf('2024-01-29')!.cycle).toBe(2);
    const c = cycleOf('2026-12-13')!;
    expect(c.day).toBeGreaterThanOrEqual(1);
    expect(c.day).toBeLessThanOrEqual(28);
    // la sera del 31 dicembre in Italia (UTC+1) è ancora il 31; un'ora dopo la mezzanotte locale è il 1°
    expect(localDate(new Date('2026-12-31T22:30:00Z'), 60)).toBe('2026-12-31');
    expect(localDate(new Date('2026-12-31T23:30:00Z'), 60)).toBe('2027-01-01');
    // cambio dell'ora (29 marzo 2026): stesse date di calendario
    expect(localDate(new Date('2026-03-29T00:30:00Z'), 60)).toBe('2026-03-29');
    expect(localDate(new Date('2026-03-29T22:30:00Z'), 120)).toBe('2026-03-30');
    // giorni consecutivi attraverso l'anno: giorni diversi, nessun buco
    const a = cycleOf('2026-12-31')!;
    const b = cycleOf('2027-01-01')!;
    expect(b.day === a.day + 1 || (a.day === 28 && b.day === 1)).toBe(true);
  });

  it('almeno 12 combinazioni; stessa data e versione = stessa sfida; nel ciclo escono tutte', () => {
    expect(COMBOS.length).toBeGreaterThanOrEqual(12);
    expect(challengeFor('2026-12-13')).toEqual(challengeFor('2026-12-13'));
    expect(challengeFor('2026-12-13', 2)!.seed).not.toBe(challengeFor('2026-12-13', 1)!.seed);
    const start = cycleOf('2026-12-13')!.start;
    const combos = new Set(challengeArchive(start, 0).map((c) => c.combo));
    const cycle = Array.from({ length: 28 }, (_, i) => challengeFor(new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10))!.combo);
    expect(new Set(cycle).size).toBe(COMBOS.length);
    expect(combos.size).toBe(0);
  });

  it('premio solo nel giorno della sfida e una volta; record e differenza; archivio allenabile', () => {
    const def = challengeFor('2026-12-13')!;
    let r = recordChallenge(emptyChallenges(), def, { score: 500, rounds: 12, gameKey: 'g1' }, '2026-12-13');
    expect(r.rewarded).toBe(true);
    expect(r.delta).toBeNull();
    r = recordChallenge(r.progress, def, { score: 800, rounds: 11, gameKey: 'g2' }, '2026-12-13');
    expect(r.rewarded).toBe(false);
    expect(r.delta).toBe(300);
    const dup = recordChallenge(r.progress, def, { score: 900, rounds: 11, gameKey: 'g2' }, '2026-12-13');
    expect(dup.progress).toEqual(r.progress);
    const late = recordChallenge(r.progress, challengeFor('2026-12-10')!, { score: 900, rounds: 9, gameKey: 'g3' }, '2026-12-13');
    expect(late.rewarded).toBe(false);
    const h = challengeHistory(late.progress, def);
    expect(h.attempts).toHaveLength(2);
    expect(h.best!.score).toBe(800);
    expect(challengeArchive('2026-12-13')).toHaveLength(56);
    expect(parseChallenges(JSON.parse(JSON.stringify(late.progress)))).toEqual(late.progress);
    expect(parseChallenges(inCorso.challenges).attempts).toHaveLength(1);
  });

  it('confronto solo tra prove equivalenti', () => {
    const def = challengeFor('2026-12-13')!;
    expect(equivalenceKey(def)).not.toBe(equivalenceKey({ ...def, rules: { ...def.rules, parkPot: true } }));
  });

  it('la partita della sfida si valuta con la stessa logica della campagna', () => {
    const def = challengeFor('2026-12-13')!;
    const c: GameContext = { board: boardChoice(def.boardId).data, cards };
    const s = createChallengeGame(def, c);
    const out = evaluateStage(challengeStage(def), s, [], c);
    expect(out.finished).toBe(false);
    expect(s.rules.maxRounds).toBe(def.maxRounds);
  });
});
