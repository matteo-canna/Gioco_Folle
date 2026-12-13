// C3-C4: progetti cittadini e catene di conseguenze (regole facoltative della campagna).
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chainChoices, chooseBotAction, contributionLimit, createGame, fairShareLeft, CHAINS, isUndoable, PROJECTS, projectRentFactor, computeRent, replay, splitDividend, type GameContext, type GameState } from '../src/engine';
import { validateChains, validateProjects } from '../src/engine/cityCheck';

const lago: GameContext = { board: boardChoice('lago').data, cards };
const alpi: GameContext = { board: boardChoice('alpi').data, cards };

function game(ctx: GameContext, rules = { projects: true, chains: true }, seed = 5): GameState {
  return createGame([{ name: 'Anna' }, { name: 'Bruno', isBot: true }], ctx, { seatBonus: 0, ...rules }, seed);
}

describe('progetti cittadini', () => {
  it('nove progetti, tre per città, tre fasi ciascuno, riferimenti validi', () => {
    expect(PROJECTS).toHaveLength(9);
    for (const city of ['lago', 'alpi', 'venti']) expect(PROJECTS.filter((p) => p.boardId === city)).toHaveLength(3);
    expect(validateProjects()).toEqual([]);
  });

  it('senza la regola non ci sono progetti e gli affitti restano quelli di prima', () => {
    const s = game(lago, { projects: false, chains: false });
    expect(s.projects).toBeUndefined();
    expect(projectRentFactor(s, 'pescatori')).toBe(1);
  });

  it('contributo: limiti, fase completata, beneficio una sola volta, annullabile', () => {
    let s = game(lago);
    expect(Object.keys(s.projects!)).toEqual(['lago-pontile', 'lago-mercato', 'lago-lungolago']);
    // il mercato non chiede vie; nel primo giro della fase ognuno ne può versare la sua parte (180 / 2 = 90)
    expect(contributionLimit(s, lago, 'lago-mercato', 0)).toBe(90);
    expect(contributionLimit(s, lago, 'lago-pontile', 0)).toBe(0); // serve una via dei Pescatori
    expect(() => applyAction(s, { type: 'contributeProject', projectId: 'lago-mercato', amount: 10 }, lago)).toThrow(); // sotto il minimo
    expect(() => applyAction(s, { type: 'contributeProject', projectId: 'lago-mercato', amount: 100 }, lago)).toThrow(); // oltre la parte equa
    s = applyAction(s, { type: 'contributeProject', projectId: 'lago-mercato', amount: 90 }, lago);
    expect(s.players[0].money).toBe(1410);
    expect(s.projects!['lago-mercato']).toMatchObject({ stage: 0, progress: 90, target: 180, contributors: { 0: 90 } });
    expect(contributionLimit(s, lago, 'lago-mercato', 0)).toBe(0); // parte equa raggiunta
    expect(isUndoable({ type: 'contributeProject', projectId: 'x', amount: 1 })).toBe(true);
  });

  it('fasi, dividendo diviso in proporzione e bonus d\'affitto solo con la regola', () => {
    const s = game(lago);
    const p = s.projects!['lago-mercato'];
    p.stage = 2;
    p.contributors = { 0: 300, 1: 100 };
    expect(splitDividend(s, p, 20)).toEqual({ 0: 15, 1: 5 });
    s.ownership['lg-bancarelle-1'] = { owner: 1, houses: 0, mortgaged: false };
    const base = computeRent({ ...s, projects: undefined }, lago, 'lg-bancarelle-1', 7);
    expect(computeRent(s, lago, 'lg-bancarelle-1', 7)).toBe(Math.round(base * 1.2));
  });

  it('dividendi pagati a ogni nuovo giro, rigiocando il registro si ottiene lo stesso stato', () => {
    const ctx = lago;
    const initial = game(ctx);
    let s = initial;
    const actions: Parameters<typeof applyAction>[1][] = [];
    const push = (a: Parameters<typeof applyAction>[1]) => {
      actions.push(a);
      s = applyAction(s, a, ctx);
    };
    // Anna versa la sua parte equa, poi al giro dopo il resto, e completa la prima fase del mercato
    push({ type: 'contributeProject', projectId: 'lago-mercato', amount: 90 });
    let guard = 0;
    while (s.round < 2 && guard++ < 200) push(s.current === 0 && s.phase === 'endTurn' ? { type: 'endTurn' } : chooseBotAction(s, ctx));
    while (s.current !== 0 && guard++ < 400) push(chooseBotAction(s, ctx));
    const rest = s.projects!['lago-mercato'].target - s.projects!['lago-mercato'].progress;
    if (s.projects!['lago-mercato'].stage === 0) push({ type: 'contributeProject', projectId: 'lago-mercato', amount: rest });
    expect(s.projects!['lago-mercato'].stage).toBe(1);
    const moneyBefore = s.players[0].money;
    while (s.round < 3 && s.phase !== 'gameOver' && guard++ < 800) push(s.current === 0 ? (s.phase === 'endTurn' ? { type: 'endTurn' } : chooseBotAction(s, ctx)) : chooseBotAction(s, ctx));
    expect(s.players[0].money).toBeGreaterThanOrEqual(moneyBefore - 400); // ha incassato 20 di dividendo al giro 3 (oltre a eventuali spese)
    const again = replay(initial, actions, { board: ctx.board, cards: ctx.cards });
    expect(again).toEqual(s);
  });
});

describe('catene di conseguenze', () => {
  it('quattro catene per città con due scelte, ripiego sempre sostenibile', () => {
    expect(CHAINS).toHaveLength(12);
    expect(validateChains()).toEqual([]);
    for (const c of CHAINS) {
      const fb = c.options.find((o) => o.id === c.fallback)!;
      expect(fb.now).toBeGreaterThanOrEqual(0);
    }
  });

  it('offerta da carta, scelta, scadenza ritardata', () => {
    let s = game(lago);
    // la prossima carta Sorte di Anna è lg-sorte-17: mettila in cima e portala sulla casella Sorte
    s.decks.sorte = ['lg-sorte-17', ...s.decks.sorte.filter((c) => c !== 'lg-sorte-17')];
    s.players[0].position = 0;
    s = applyAction(s, { type: 'roll' }, { ...lago, rng: diceRng(3, 4) });
    expect(s.chains!.pending).toEqual([{ chainId: 'lago-foto-turisti', player: 0, offeredRound: 1, armed: true }]);
    const opts = chainChoices(s, lago, 0);
    expect(opts.map((o) => [o.option, o.legal, o.maxCost])).toEqual([['a', true, 60], ['b', true, 0]]);
    const money = s.players[0].money;
    s = applyAction(s, { type: 'chooseChain', chainId: 'lago-foto-turisti', option: 'a' }, lago);
    expect(s.players[0].money).toBe(money - 60);
    expect(s.chains!.scheduled).toEqual([{ chainId: 'lago-foto-turisti', option: 'a', player: 0, dueRound: 4, amount: 140 }]);
  });

  it('senza scelta vale il ripiego alla fine del turno', () => {
    let s = game(lago);
    s.decks.sorte = ['lg-sorte-17', ...s.decks.sorte.filter((c) => c !== 'lg-sorte-17')];
    s = applyAction(s, { type: 'roll' }, { ...lago, rng: diceRng(3, 4) });
    while (s.phase !== 'endTurn') s = applyAction(s, s.phase === 'buy' ? { type: 'decline' } : chooseBotAction(s, lago), lago);
    const money = s.players[0].money;
    s = applyAction(s, { type: 'endTurn' }, lago);
    expect(s.chains!.pending).toEqual([]);
    expect(s.players[0].money).toBe(money + 20);
    expect(s.chains!.scheduled[0]).toMatchObject({ option: 'b', player: 0 });
  });

  it('conseguenza decade se il giocatore fallisce', () => {
    const s = game(alpi);
    s.chains!.scheduled.push({ chainId: 'alpi-legna-inverno', option: 'a', player: 1, dueRound: 2, amount: 150 });
    s.players[1].bankrupt = true;
    const next = applyAction(s, { type: 'roll' }, { ...alpi, rng: diceRng(1, 2) });
    expect(next.chains!.scheduled).toEqual([]);
    expect(next.chains!.resolved[0]).toMatchObject({ outcome: 'void', player: 1 });
  });
});

function diceRng(...values: number[]) {
  let i = 0;
  return () => (i < values.length ? (values[i++] - 1) / 6 + 0.01 : 0.5);
}

describe('parte equa dei progetti', () => {
  it('nel primo giro di una fase ognuno versa al massimo la sua parte, dal giro dopo il tetto sparisce', () => {
    const ctx = lago;
    let s = createGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], ctx, { seatBonus: 0, projects: true }, 7);
    expect(fairShareLeft(s, ctx, 'lago-mercato', 0)).toBe(45);
    s = applyAction(s, { type: 'contributeProject', projectId: 'lago-mercato', amount: 45 }, ctx);
    expect(fairShareLeft(s, ctx, 'lago-mercato', 0)).toBe(0);
    // un giro dopo, al turno dello stesso posto, il tetto non c'è più
    const later = structuredClone(s);
    later.round = 2;
    later.current = 0;
    later.phase = 'endTurn';
    delete later.projects!['lago-mercato'].turnSpent;
    expect(fairShareLeft(later, ctx, 'lago-mercato', 0)).toBe(Infinity);
    expect(contributionLimit(later, ctx, 'lago-mercato', 0)).toBe(120);
  });

  it('una fase completata riapre la parte equa dal giro e dal posto in cui si chiude', () => {
    const ctx = lago;
    const s = createGame([{ name: 'A' }, { name: 'B' }], ctx, { seatBonus: 0, projects: true }, 7);
    s.round = 4;
    s.phase = 'endTurn';
    s.projects!['lago-mercato'].progress = 150;
    const t = applyAction(s, { type: 'contributeProject', projectId: 'lago-mercato', amount: 30 }, ctx);
    expect(t.projects!['lago-mercato']).toMatchObject({ stage: 1, progress: 0, opened: [4, 0] });
    expect(t.projects!['lago-mercato'].stageSpent).toBeUndefined();
    expect(fairShareLeft(t, ctx, 'lago-mercato', 0)).toBe(140); // 280 / 2
  });
});
