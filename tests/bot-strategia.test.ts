// Strategia del computer su più turni: caratteri diversi, rivali, compagni di squadra,
// proposte respinte, aste segrete, determinismo e motivazioni per le reazioni.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import {
  applyAction,
  chooseBotAction,
  createGame,
  explainBotAction,
  groupProspect,
  reachOdds,
  reactionReasons,
  recentlyRejected,
  rentExposure,
  rivalThreats,
  seededRng,
  teammateNeeding,
  MAX_COUNTERS,
  REJECT_MEMORY_ROUNDS,
  type BotProfile,
  type GameContext,
  type GameState,
} from '../src/engine';
import { ctxWith, indexOf, newGame, own } from './helpers';

const ctx: GameContext = { board, cards, rng: () => 0.5 };

function bots(names: string[], profile: BotProfile = { level: 'normale', style: 'equilibrato' }, rules = {}): GameState {
  const s = createGame(names, { board, cards, rng: () => 0.999 }, { seatBonus: 0, ...rules });
  for (const p of s.players) {
    p.isBot = true;
    p.bot = { ...profile };
  }
  return s;
}

// Anna (0) è ferma su "spaceId" e deve decidere se comprare.
function onBuy(s: GameState, spaceId: string, money: number, profile?: BotProfile): GameState {
  if (profile) s.players[0].bot = profile;
  s.phase = 'buy';
  s.players[0].position = indexOf(spaceId);
  s.players[0].money = money;
  return s;
}

function endTurn(s: GameState, money?: number): GameState {
  s.phase = 'endTurn';
  if (money !== undefined) s.players[0].money = money;
  return s;
}

describe('valutazioni su più turni', () => {
  it('probabilità di fermarsi su una casella con due dadi', () => {
    // a 7 passi: 6 combinazioni su 36 al primo lancio
    expect(reachOdds(40, 0, 7, 1)).toBeCloseTo(6 / 36);
    expect(reachOdds(40, 0, 1, 1)).toBe(0);
    const three = reachOdds(40, 0, 14, 3);
    expect(three).toBeGreaterThan(reachOdds(40, 0, 14, 1));
    expect(three).toBeLessThanOrEqual(1);
    // vale per qualunque numero di caselle
    expect(reachOdds(24, 20, 2, 1)).toBeCloseTo(DICE6(6));
  });

  it('situazione di un quartiere vista da un giocatore', () => {
    const s = newGame(['Anna', 'Bruno']);
    expect(groupProspect(s, ctx, 0, 'borgo')).toBe('open');
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    expect(groupProspect(s, ctx, 0, 'borgo')).toBe('oneAway');
    own(s, 'borgo-3', 1);
    expect(groupProspect(s, ctx, 0, 'borgo')).toBe('contested');
    expect(groupProspect(s, ctx, 1, 'borgo')).toBe('contested');
    expect(groupProspect(s, ctx, 1, 'periferia')).toBe('open');
    own(s, 'periferia-1', 0);
    expect(groupProspect(s, ctx, 1, 'periferia')).toBe('blocked');
  });

  it('riconosce il rivale che sta per chiudere un quartiere, non il compagno di squadra', () => {
    const s = bots(['Anna', 'Bruno', 'Carla', 'Dario'], undefined, { teams: true });
    // Bruno (squadra 1) e Carla (squadra 0, compagna di Anna) hanno due vie del Borgo e del Mercato
    own(s, 'borgo-1', 1);
    own(s, 'borgo-2', 1);
    own(s, 'mercato-1', 2);
    own(s, 'mercato-2', 2);
    const threats = rivalThreats(s, ctx, 0);
    expect(threats.map((t) => [t.player, t.spaceId])).toEqual([[1, 'borgo-3']]);
    expect(threats[0].holder).toBeNull();
    expect(threats[0].rentAtStake).toBeGreaterThan(0);
    expect(teammateNeeding(s, ctx, 0, 'mercato-3')).toBe(2);
    expect(teammateNeeding(s, ctx, 0, 'borgo-3')).toBeNull();
  });

  it('rischio di affitti: conta solo gli avversari', () => {
    const s = bots(['Anna', 'Bruno', 'Carla', 'Dario'], undefined, { teams: true });
    own(s, 'lungolago-2', 2, 5); // compagna: non fa pagare
    expect(rentExposure(s, ctx, 0).max).toBe(0);
    own(s, 'lungolago-2', 1, 5);
    expect(rentExposure(s, ctx, 0).max).toBeGreaterThan(1000);
  });
});

describe('i caratteri decidono in modo diverso', () => {
  it('il prudente protegge la cassa davanti a un affitto molto alto', () => {
    const make = (style: BotProfile['style']) => {
      const s = onBuy(bots(['Anna', 'Bruno']), 'mercato-1', 700, { level: 'normale', style });
      own(s, 'lungolago-1', 1, 5);
      own(s, 'lungolago-2', 1, 5);
      return chooseBotAction(s, ctx).type;
    };
    expect(make('equilibrato')).toBe('buy');
    expect(make('prudente')).toBe('decline');
  });

  it('il collezionista privilegia i quartieri che può ancora completare', () => {
    const open = (style: BotProfile['style']) => chooseBotAction(onBuy(bots(['Anna', 'Bruno']), 'mercato-1', 200, { level: 'normale', style }), ctx).type;
    expect(open('collezionista')).toBe('buy');
    expect(open('equilibrato')).toBe('decline');
    // stesso prezzo e stessi soldi, ma il Mercato è già avviato da Bruno
    const s = onBuy(bots(['Anna', 'Bruno']), 'mercato-1', 200, { level: 'normale', style: 'collezionista' });
    own(s, 'mercato-2', 1);
    expect(chooseBotAction(s, ctx).type).toBe('decline');
  });

  it('il costruttore tiene i soldi per portare il suo quartiere a tre case', () => {
    const make = (style: BotProfile['style']) => {
      const s = onBuy(bots(['Anna', 'Bruno']), 'mercato-1', 330, { level: 'normale', style });
      own(s, 'periferia-1', 0);
      own(s, 'periferia-2', 0);
      return chooseBotAction(s, ctx).type;
    };
    expect(make('equilibrato')).toBe('buy');
    expect(make('costruttore')).toBe('decline');
  });

  it('il costruttore porta prima ogni quartiere a tre case', () => {
    const make = (style: BotProfile['style']) => {
      const s = endTurn(bots(['Anna', 'Bruno']), 2000);
      s.players[0].bot = { level: 'normale', style };
      own(s, 'periferia-1', 0, 3);
      own(s, 'periferia-2', 0, 3);
      for (const id of ['mercato-1', 'mercato-2', 'mercato-3']) own(s, id, 0);
      const a = chooseBotAction(s, ctx);
      return a.type === 'build' ? a.spaceId.split('-')[0] : a.type;
    };
    // l'equilibrato guarda l'affitto in più (la quarta casa in Periferia), il costruttore
    // prima porta anche il Mercato a tre case
    expect(make('equilibrato')).toBe('periferia');
    expect(make('costruttore')).toBe('mercato');
  });

  it('il mercante offre una via sparsa più soldi quando i contanti non bastano', () => {
    const make = (style: BotProfile['style']) => {
      const s = endTurn(bots(['Anna', 'Bruno']), 250);
      s.players[0].bot = { level: 'normale', style };
      own(s, 'borgo-1', 0);
      own(s, 'borgo-2', 0);
      own(s, 'borgo-3', 1);
      own(s, 'mercato-1', 0);
      own(s, 'mercato-2', 1);
      return chooseBotAction(s, ctx);
    };
    expect(make('equilibrato').type).not.toBe('proposeTrade');
    expect(make('mercante')).toEqual({
      type: 'proposeTrade',
      offer: { to: 1, give: { money: 140, spaces: ['mercato-1'] }, get: { money: 0, spaces: ['borgo-3'] } },
    });
  });

  it('il mercante risponde a un\'offerta mista bassa chiedendo la differenza', () => {
    let s = bots(['Anna', 'Bruno']);
    s.players[0].isBot = false;
    s.players[1].bot = { level: 'normale', style: 'mercante' };
    s = endTurn(s, 1000);
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1);
    own(s, 'fermata-nord', 0);
    s = applyAction(s, { type: 'proposeTrade', offer: { to: 1, give: { money: 50, spaces: ['fermata-nord'] }, get: { money: 0, spaces: ['borgo-3'] } } }, ctx);
    const a = chooseBotAction(s, ctx);
    expect(a.type).toBe('counterTrade');
    if (a.type !== 'counterTrade') return;
    expect(a.offer.give.spaces).toEqual(['borgo-3']);
    expect(a.offer.get.spaces).toEqual(['fermata-nord']);
    expect(a.offer.get.money).toBeGreaterThan(50);
    // la controproposta è valida per il motore
    expect(() => applyAction(s, a, ctx)).not.toThrow();
  });
});

describe('trattative realistiche', () => {
  function proposal() {
    const s = endTurn(bots(['Anna', 'Bruno']), 1500);
    s.players[1].isBot = false;
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1);
    return s;
  }

  it('non ripropone lo stesso scambio appena respinto, lo riprova dopo qualche giro', () => {
    let s = proposal();
    const first = chooseBotAction(s, ctx);
    expect(first.type).toBe('proposeTrade');
    s = applyAction(s, first, ctx);
    s = applyAction(s, { type: 'rejectTrade' }, ctx);
    expect(s.rejectedTrades).toHaveLength(1);
    // turno dopo: niente stessa proposta
    s.tradeProposedThisTurn = false;
    expect(chooseBotAction(s, ctx).type).not.toBe('proposeTrade');
    if (first.type === 'proposeTrade') expect(recentlyRejected(s, 0, first.offer)).toBe(true);
    // passati abbastanza giri ci riprova
    s.round += REJECT_MEMORY_ROUNDS;
    expect(chooseBotAction(s, ctx)).toEqual(first);
  });

  it('dopo una controproposta respinta non insiste con la stessa offerta', () => {
    let s = proposal();
    const first = chooseBotAction(s, ctx);
    s = applyAction(s, first, ctx);
    // Bruno chiede molto di più; Anna (computer) rifiuta
    s = applyAction(s, { type: 'counterTrade', offer: { give: { money: 0, spaces: ['borgo-3'] }, get: { money: 900, spaces: [] } } }, ctx);
    expect(chooseBotAction(s, ctx)).toEqual({ type: 'rejectTrade' });
    s = applyAction(s, { type: 'rejectTrade' }, ctx);
    s.tradeProposedThisTurn = false;
    expect(chooseBotAction(s, ctx).type).not.toBe('proposeTrade');
  });

  it('non supera mai MAX_COUNTERS controproposte', () => {
    let s = bots(['Anna', 'Bruno']);
    s.players[0].isBot = false;
    s = endTurn(s, 1500);
    own(s, 'borgo-3', 1);
    s = applyAction(s, { type: 'proposeTrade', offer: { to: 1, give: { money: 100, spaces: [] }, get: { money: 0, spaces: ['borgo-3'] } } }, ctx);
    expect(chooseBotAction(s, ctx).type).toBe('counterTrade');
    s.trade!.counters = MAX_COUNTERS;
    expect(chooseBotAction(s, ctx).type).toBe('rejectTrade');
  });
});

describe('squadre', () => {
  it('lascia all\'asta la via che chiude il quartiere della compagna', () => {
    const s = onBuy(bots(['Anna', 'Bruno', 'Carla', 'Dario'], undefined, { teams: true }), 'mercato-3', 1500);
    own(s, 'mercato-1', 2);
    own(s, 'mercato-2', 2);
    expect(chooseBotAction(s, ctx)).toEqual({ type: 'decline' });
    expect(explainBotAction(s, { type: 'decline' }, ctx)).toEqual([{ code: 'helpsTeammate', player: 0, other: 2, spaceId: 'mercato-3' }]);
  });

  it('all\'asta non alza il prezzo alla compagna che completa', () => {
    const s = bots(['Anna', 'Bruno', 'Carla', 'Dario'], undefined, { teams: true });
    own(s, 'mercato-1', 2);
    own(s, 'mercato-2', 2);
    s.phase = 'auction';
    s.auction = { spaceId: 'mercato-3', highestBid: 0, highestBidder: null, bidders: [0, 1, 2, 3], turn: 0 };
    expect(chooseBotAction(s, ctx)).toEqual({ type: 'pass' });
    // Bruno invece rilancia per bloccare
    s.auction.turn = 1;
    expect(chooseBotAction(s, ctx).type).toBe('bid');
  });

  it('passa alla compagna la via che le chiude un quartiere', () => {
    const s = endTurn(bots(['Anna', 'Bruno', 'Carla', 'Dario'], undefined, { teams: true }), 1500);
    own(s, 'mercato-1', 2);
    own(s, 'mercato-2', 2);
    own(s, 'mercato-3', 0);
    const a = chooseBotAction(s, ctx);
    expect(a).toMatchObject({ type: 'proposeTrade', offer: { to: 2, give: { spaces: ['mercato-3'] } } });
    const next = applyAction(s, a, ctx);
    expect(chooseBotAction(next, ctx)).toEqual({ type: 'acceptTrade' });
  });
});

describe('informazioni accessibili e riproducibilità', () => {
  it('all\'asta segreta l\'offerta non dipende dalle buste degli altri', () => {
    const s = bots(['Anna', 'Bruno', 'Carla'], undefined, { secretAuctions: true });
    s.phase = 'auction';
    s.auction = { spaceId: 'mercato-1', highestBid: 0, highestBidder: null, bidders: [0, 1, 2], turn: 2, secret: true, sealedBids: { 0: 10, 1: 20 } };
    const a = chooseBotAction(s, ctx);
    s.auction.sealedBids = { 0: 400, 1: 300 };
    expect(chooseBotAction(s, ctx)).toEqual(a);
    expect(explainBotAction(s, a, ctx)).toEqual([]);
  });

  it('stesso stato e stesso seme: stesse scelte e nessuna azione non valida, anche in squadre', () => {
    for (const rules of [{}, { teams: true, secretAuctions: true }]) {
      const run = () => {
        const c: GameContext = { board, cards, rng: seededRng(77) };
        const styles = ['equilibrato', 'costruttore', 'collezionista', 'prudente'] as const;
        let s = createGame(styles.map((style, i) => ({ name: `P${i}`, isBot: true, bot: { level: 'difficile' as const, style } })), c, { maxRounds: 25, ...rules }, 5);
        const actions: string[] = [];
        while (s.phase !== 'gameOver') {
          const a = chooseBotAction(s, c);
          actions.push(a.type);
          s = applyAction(s, a, c);
        }
        return { actions, winner: s.winner };
      };
      expect(run()).toEqual(run());
    }
  });
});

describe('motivazioni per le reazioni', () => {
  it('quartiere completato e rivalità', () => {
    const s = onBuy(bots(['Anna', 'Bruno']), 'borgo-3', 1500);
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    expect(explainBotAction(s, { type: 'buy' }, ctx)).toEqual([{ code: 'completesGroup', player: 0, group: 'borgo', spaceId: 'borgo-3' }]);
    const after = applyAction(s, { type: 'buy' }, ctx);
    expect(reactionReasons(s, after, { type: 'buy' }, ctx)).toContainEqual({ code: 'groupCompleted', player: 0, group: 'borgo' });

    // Bruno prende la via che mancava ad Anna
    const t = onBuy(bots(['Anna', 'Bruno']), 'borgo-3', 1500);
    t.current = 1;
    t.players[1].position = indexOf('borgo-3');
    own(t, 'borgo-1', 0);
    own(t, 'borgo-2', 0);
    const t2 = applyAction(t, { type: 'buy' }, ctx);
    expect(reactionReasons(t, t2, { type: 'buy' }, ctx)).toContainEqual({ code: 'rivalry', player: 0, other: 1, spaceId: 'borgo-3', group: 'borgo' });
  });

  it('proposta respinta e grande affitto', () => {
    let s = endTurn(bots(['Anna', 'Bruno']), 1500);
    own(s, 'borgo-3', 1);
    s = applyAction(s, { type: 'proposeTrade', offer: { to: 1, give: { money: 10, spaces: [] }, get: { money: 0, spaces: ['borgo-3'] } } }, ctx);
    const after = applyAction(s, { type: 'rejectTrade' }, ctx);
    expect(reactionReasons(s, after, { type: 'rejectTrade' }, ctx)).toContainEqual({ code: 'tradeRejected', player: 0, other: 1 });

    const r = newGame(['Anna', 'Bruno']);
    own(r, 'lungolago-2', 1, 5);
    // Anna parte da lungolago-2 meno 7 e fa 3+4
    r.players[0].position = indexOf('lungolago-2') - 7;
    const r2 = applyAction(r, { type: 'roll' }, ctxWith(3, 4));
    const reasons = reactionReasons(r, r2, { type: 'roll' }, ctx);
    expect(reasons.find((x) => x.code === 'bigRent')).toMatchObject({ player: 0, other: 1 });
  });
});

// probabilità di un totale "n" con due dadi
function DICE6(n: number): number {
  return [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1][n] / 36;
}
