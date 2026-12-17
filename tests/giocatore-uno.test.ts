// Mosse di chi tiene la partita: cambiare nome, personaggio, persona/computer e togliere un giocatore.
import { describe, it, expect } from 'vitest';
import { board, cards } from '../src/data';
import { applyAction, isSeatAction, isUndoable, newSave, replay, type GameState } from '../src/engine';
import { ctxWith, newGame, own } from './helpers';

const ctx = () => ctxWith();

describe('modifica di un posto', () => {
  it('cambia nome, personaggio e chi gioca', () => {
    const s = newGame(['Anna', 'Bruno', 'Carla']);
    const look = { character: 'muratore', color: '#123456', hat: false, cape: false, item: '' };
    const n = applyAction(s, { type: 'editPlayer', playerId: 1, name: '  Beppe ', appearance: look, isBot: true, bot: { level: 'difficile', style: 'prudente' } }, ctx());
    expect(n.players[1].name).toBe('Beppe');
    expect(n.players[1].appearance).toEqual(look);
    expect(n.players[1].isBot).toBe(true);
    expect(n.players[1].bot).toEqual({ level: 'difficile', style: 'prudente' });
    const back = applyAction(n, { type: 'editPlayer', playerId: 1, isBot: false }, ctx());
    expect(back.players[1].isBot).toBe(false);
    expect(back.players[1].bot).toBeUndefined();
    // il turno e la fase non cambiano
    expect(back.current).toBe(s.current);
    expect(back.phase).toBe(s.phase);
  });

  it('rifiuta nomi vuoti, aspetti rovinati e livelli inventati', () => {
    const s = newGame();
    expect(() => applyAction(s, { type: 'editPlayer', playerId: 0, name: '   ' }, ctx())).toThrow();
    expect(() => applyAction(s, { type: 'editPlayer', playerId: 0, appearance: { character: 'x', color: 'rosso' } as never }, ctx())).toThrow();
    expect(() => applyAction(s, { type: 'editPlayer', playerId: 0, isBot: true, bot: { level: 'pazzo', style: 'prudente' } as never }, ctx())).toThrow();
    expect(() => applyAction(s, { type: 'editPlayer', playerId: 7, name: 'X' }, ctx())).toThrow();
  });

  it('si può fare anche con uno scambio in sospeso', () => {
    const s = newGame(['Anna', 'Bruno']);
    s.trade = { from: 0, to: 1, give: { money: 10, spaces: [] }, get: { money: 0, spaces: [] } };
    const n = applyAction(s, { type: 'editPlayer', playerId: 1, isBot: true }, ctx());
    expect(n.players[1].isBot).toBe(true);
    expect(n.trade).not.toBeNull();
  });
});

describe('togliere un giocatore', () => {
  it('le sue proprietà tornano libere alla banca, case comprese, e i soldi spariscono', () => {
    const s = newGame(['Anna', 'Bruno', 'Carla']);
    own(s, 'periferia-1', 1, 2);
    own(s, 'periferia-2', 1, 2);
    own(s, 'borgo-1', 2);
    s.players[1].jailCards = [cards.cards.find((c) => c.effect.kind === 'getOutOfJailFree')!.id];
    const deck = cards.cards.find((c) => c.effect.kind === 'getOutOfJailFree')!.deck;
    const before = s.decks[deck]!.length;
    const n = applyAction(s, { type: 'removePlayer', playerId: 1 }, ctx());
    expect(n.players[1].bankrupt).toBe(true);
    expect(n.players[1].left).toBe(true);
    expect(n.players[1].money).toBe(0);
    expect(n.ownership['periferia-1']).toBeUndefined();
    expect(n.ownership['periferia-2']).toBeUndefined();
    expect(n.ownership['borgo-1']?.owner).toBe(2);
    expect(n.decks[deck]!.length).toBe(before + 1);
    expect(n.phase).toBe('roll');
    expect(n.current).toBe(0);
  });

  it('se tocca a lui, il turno passa al prossimo', () => {
    const s = newGame(['Anna', 'Bruno', 'Carla']);
    const n = applyAction(s, { type: 'removePlayer', playerId: 0 }, ctx());
    expect(n.current).toBe(1);
    expect(n.phase).toBe('roll');
    // il giro dopo salta chi è uscito
    const m = applyAction(n, { type: 'removePlayer', playerId: 2 }, ctx());
    expect(m.phase).toBe('gameOver');
    expect(m.winner).toBe(1);
  });

  it('con due giocatori, togliendone uno vince l\'altro', () => {
    const n = applyAction(newGame(), { type: 'removePlayer', playerId: 1 }, ctx());
    expect(n.phase).toBe('gameOver');
    expect(n.winner).toBe(0);
  });

  it('a metà asta in cui partecipa si aspetta; lo scambio con lui si annulla', () => {
    const s = newGame(['Anna', 'Bruno', 'Carla']);
    s.phase = 'auction';
    s.auction = { spaceId: 'periferia-1', highestBid: 0, highestBidder: null, bidders: [0, 1, 2], turn: 0 };
    expect(() => applyAction(s, { type: 'removePlayer', playerId: 1 }, ctx())).toThrow(/asta/);
    const t = newGame(['Anna', 'Bruno', 'Carla']);
    t.trade = { from: 0, to: 2, give: { money: 10, spaces: [] }, get: { money: 0, spaces: [] } };
    const n = applyAction(t, { type: 'removePlayer', playerId: 2 }, ctx());
    expect(n.trade).toBeNull();
  });

  it('chi deve soldi a chi esce non li deve più a lui', () => {
    const s = newGame(['Anna', 'Bruno', 'Carla']);
    s.players[0].money = -50;
    s.creditor = 2;
    s.phase = 'endTurn';
    const n = applyAction(s, { type: 'removePlayer', playerId: 2 }, ctx());
    expect(n.creditor).toBeNull();
  });

  it('non si toglie due volte e non si annulla', () => {
    const n = applyAction(newGame(['A', 'B', 'C']), { type: 'removePlayer', playerId: 1 }, ctx());
    expect(() => applyAction(n, { type: 'removePlayer', playerId: 1 }, ctx())).toThrow();
    expect(isUndoable({ type: 'removePlayer', playerId: 1 })).toBe(false);
    expect(isSeatAction({ type: 'removePlayer', playerId: 1 })).toBe(true);
    expect(isSeatAction({ type: 'roll' })).toBe(false);
  });

  it('il registro rigiocato arriva allo stesso stato', () => {
    const gctx = { board, cards, rng: () => 0.5 };
    const start = newGame(['Anna', 'Bruno', 'Carla']);
    const { initial, actions } = newSave(start, 'lago');
    let s: GameState = start;
    for (const a of [{ type: 'editPlayer', playerId: 2, name: 'Cri', isBot: true }, { type: 'removePlayer', playerId: 1 }] as const) {
      s = applyAction(s, a, gctx);
      actions.push(a);
    }
    expect(replay(initial, actions, gctx)).toEqual(s);
  });
});
