import { describe, it, expect } from 'vitest';
import { board, cards } from '../src/data';
import { applyAction, createGame } from '../src/engine';
import { tutorialTip, TIP_IDS } from '../src/ui/tutorial';
import { ctxWith, newGame, own } from './helpers';

const ctx = { board, cards, rng: () => 0.999 };

describe('tutorial', () => {
  it('alla prima mossa dà il benvenuto, poi non lo ripete', () => {
    const s = newGame();
    expect(tutorialTip(s, ctx, new Set())?.id).toBe('start');
    expect(tutorialTip(s, ctx, new Set(['start']))).toBeNull();
  });

  it('non mostra consigli quando tocca al computer', () => {
    const s = createGame([{ name: 'Bot', isBot: true }, 'Anna'], ctx, { seatBonus: 0 });
    expect(tutorialTip(s, ctx, new Set())).toBeNull();
  });

  it('spiega l\'acquisto e poi l\'asta', () => {
    let s = applyAction(newGame(), { type: 'roll' }, ctxWith(1, 2)); // casella 3: proprietà libera
    expect(s.phase).toBe('buy');
    expect(tutorialTip(s, ctx, new Set())?.id).toBe('buy');
    s = applyAction(s, { type: 'decline' }, ctxWith());
    expect(tutorialTip(s, ctx, new Set())?.id).toBe('auction');
  });

  it('il debito ha la precedenza su tutto', () => {
    const s = newGame();
    s.players[0].money = -10;
    s.phase = 'endTurn';
    own(s, 'periferia-1', 0);
    expect(tutorialTip(s, ctx, new Set())?.id).toBe('debt');
  });

  it('con tutto il quartiere suggerisce di costruire', () => {
    const s = newGame();
    s.phase = 'endTurn';
    own(s, 'periferia-1', 0);
    own(s, 'periferia-2', 0);
    expect(tutorialTip(s, ctx, new Set())?.id).toBe('group');
    expect(tutorialTip(s, ctx, new Set(['group']))?.id).toBe('owned');
  });

  it('quando sono stati visti tutti non resta niente', () => {
    const s = newGame();
    expect(tutorialTip(s, ctx, new Set(TIP_IDS))).toBeNull();
  });

  it('mostra i 7 nuovi consigli una volta sola e uno alla volta per le regole nuove (C2)', () => {
    // 1) carta a scelta
    const cardState = newGame();
    cardState.phase = 'cardChoice';
    expect(tutorialTip(cardState, ctx, new Set())?.id).toBe('cardChoice');
    expect(tutorialTip(cardState, ctx, new Set(['cardChoice']))).toBeNull();

    // 2) asta segreta
    const secAuc = createGame(['A', 'B'], ctx, { secretAuctions: true });
    secAuc.phase = 'auction';
    secAuc.auction = { spaceId: 'borgo-1', highestBid: 0, highestBidder: null, bidders: [0, 1], turn: 0, secret: true };
    expect(tutorialTip(secAuc, ctx, new Set())?.id).toBe('secretAuction');
    expect(tutorialTip(secAuc, ctx, new Set(['secretAuction']))).toBeNull();

    // 3) catena di conseguenze
    const chainState = createGame(['A', 'B'], ctx, { chains: true });
    chainState.chains = { pending: [{ chainId: 'lago-foto-turisti', player: 0, offeredRound: 1, armed: true }], scheduled: [], resolved: [] };
    expect(tutorialTip(chainState, ctx, new Set())?.id).toBe('chain');

    // 4) ipoteca (sia in mortgageChoice sia possedendo una casella ipotecata)
    const mortState = newGame();
    mortState.phase = 'endTurn';
    own(mortState, 'borgo-1', 0);
    mortState.ownership['borgo-1'].mortgaged = true;
    expect(tutorialTip(mortState, ctx, new Set())?.id).toBe('mortgage');

    // 5) prestito bancario
    const loanState = createGame(['A', 'B'], ctx, { loans: true });
    loanState.phase = 'endTurn';
    loanState.players[0].money = 180;
    expect(tutorialTip(loanState, ctx, new Set())?.id).toBe('loan');

    // 6) obiettivo segreto (dopo start)
    const goalState = createGame(['A', 'B'], ctx, { secretGoals: true });
    expect(tutorialTip(goalState, ctx, new Set(['start']))?.id).toBe('secretGoal');

    // 7) progetto cittadino (dopo start)
    const projState = createGame(['A', 'B'], ctx, { projects: true });
    projState.projects = { 'lago-mercato': { id: 'lago-mercato', boardId: 'lago', stage: 0, progress: 0, target: 180, contributors: {}, completed: false } };
    expect(tutorialTip(projState, ctx, new Set(['start']))?.id).toBe('project');
  });
});
