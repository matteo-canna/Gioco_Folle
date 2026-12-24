// Prove delle trattative più varie dei computer (A4):
// due vie contro una, via + soldi, scambio reciproco con conguaglio, offerte pessime rifiutate,
// rispetto delle proposte già rifiutate, nessun quartiere regalato agli avversari e scambi di squadra.
import { describe, expect, it } from 'vitest';
import { applyAction, botKnobs, chooseBotAction, createGame, recentlyRejected, tradeCandidates, type BotProfile, type GameContext, type GameState } from '../src/engine';
import { board, cards } from '../src/data';
import { ctxWith, own } from './helpers';

const ctx: GameContext = { board, cards, rng: () => 0.5 };

function makeState(names: string[], profile: BotProfile = { level: 'normale', style: 'equilibrato' }, rules = {}): GameState {
  const s = createGame(names, { board, cards, rng: () => 0.999 }, { seatBonus: 0, ...rules });
  for (const p of s.players) {
    p.isBot = true;
    p.bot = { ...profile };
  }
  s.phase = 'endTurn';
  return s;
}

describe('computer: trattative più varie (A4)', () => {
  it('propone 2 vie sparse contro 1 per completare un quartiere quando non bastano i contanti', () => {
    const s = makeState(['Anna', 'Bruno', 'Carla']);
    s.players[0].money = 200; // troppo poco per pagare solo in contanti (minOffer 280), ma sopra riserva 150
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1); // prezzo 120, minOffer = 280
    // Anna ha due vie sparse in quartieri contesi che non completano nulla per Bruno
    own(s, 'mercato-1', 0); // 140
    own(s, 'mercato-2', 2); // di Carla -> mercato è conteso, Bruno non ha nulla lì
    own(s, 'porto-1', 0); // 180
    own(s, 'porto-2', 2); // di Carla -> porto è conteso, Bruno non ha nulla lì

    const candidates = tradeCandidates(s, ctx, botKnobs(s.players[0].bot));
    const twoForOne = candidates.find((c) => c.give.spaces.length === 2 && c.get.spaces.length === 1);
    expect(twoForOne).toBeDefined();
    expect(twoForOne!.to).toBe(1);
    expect(twoForOne!.get.spaces).toEqual(['borgo-3']);
    expect(twoForOne!.give.spaces.sort()).toEqual(['mercato-1', 'porto-1']);

    // Bruno accetta perché riceve 320 di vie >= 280 senza cedere nulla di irreparabile
    const next = applyAction(s, { type: 'proposeTrade', offer: twoForOne! }, ctx);
    expect(chooseBotAction(next, ctx)).toEqual({ type: 'acceptTrade' });
  });

  it('non propone mai 2 vie contro 1 se le due vie insieme regalerebbero un quartiere completo all\'avversario', () => {
    const s = makeState(['Anna', 'Bruno', 'Carla']);
    s.players[0].money = 200;
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1);
    // Anna ha mercato-1 e mercato-2, e Bruno ha mercato-3: dargliele entrambe gli completerebbe Mercato!
    own(s, 'mercato-1', 0);
    own(s, 'mercato-2', 0);
    own(s, 'mercato-3', 1);

    const candidates = tradeCandidates(s, ctx, botKnobs(s.players[0].bot));
    const giftingTwo = candidates.find(
      (c) => c.to === 1 && c.give.spaces.includes('mercato-1') && c.give.spaces.includes('mercato-2') && c.give.spaces.length === 2 && c.get.spaces.length === 1,
    );
    // Uno scambio reciproco è lecito solo se passa il controllo potenziale/budget; qui Borgo < Mercato quindi non lo propone!
    expect(giftingTwo).toBeUndefined();
  });

  it('propone via + soldi anche per un computer equilibrato quando mantiene la riserva', () => {
    const s = makeState(['Anna', 'Bruno', 'Carla']);
    s.players[0].money = 310; // con cash = 140 resta 170 >= riserva 150
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1); // minOffer = 280
    own(s, 'mercato-1', 0); // 140
    own(s, 'mercato-2', 2);

    const candidates = tradeCandidates(s, ctx, botKnobs(s.players[0].bot));
    const mixed = candidates.find((c) => c.give.spaces.length === 1 && c.give.money > 0 && c.get.spaces.length === 1);
    expect(mixed).toEqual({
      to: 1,
      give: { money: 140, spaces: ['mercato-1'] },
      get: { money: 0, spaces: ['borgo-3'] },
    });
  });

  it('rifiuta offerte pessime senza sprecare controproposte', () => {
    let s = makeState(['Anna', 'Bruno']);
    s.players[0].isBot = false;
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1);
    s = applyAction(
      s,
      {
        type: 'proposeTrade',
        offer: { to: 1, give: { money: 20, spaces: [] }, get: { money: 0, spaces: ['borgo-3'] } },
      },
      ctxWith(),
    );
    expect(chooseBotAction(s, ctxWith())).toEqual({ type: 'rejectTrade' });
  });

  it('non ripete un\'offerta 2-per-1 appena rifiutata e passa alla successiva (o si ferma)', () => {
    let s = makeState(['Anna', 'Bruno', 'Carla']);
    s.players[0].money = 200;
    s.players[1].isBot = false;
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1);
    own(s, 'mercato-1', 0);
    own(s, 'mercato-2', 2);
    own(s, 'porto-1', 0);
    own(s, 'porto-2', 2);

    const first = chooseBotAction(s, ctx);
    expect(first.type).toBe('proposeTrade');
    s = applyAction(s, first, ctx);
    s = applyAction(s, { type: 'rejectTrade' }, ctx);
    if (first.type === 'proposeTrade') {
      expect(recentlyRejected(s, 0, first.offer)).toBe(true);
    }
    s.tradeProposedThisTurn = false;
    const second = chooseBotAction(s, ctx);
    expect(second).not.toEqual(first);
  });

  it('in squadra aiuta il compagno a chiudere il quartiere senza spogliarlo', () => {
    const s = makeState(['Anna', 'Bruno', 'Carla', 'Dario'], { level: 'normale', style: 'equilibrato' }, { teams: true });
    s.players[2].money = 400; // Carla (squadra 0, compagna di Anna)
    own(s, 'porto-1', 2);
    own(s, 'porto-2', 2);
    own(s, 'porto-3', 0); // Anna ha l'ultima via del Porto di Carla
    const action = chooseBotAction(s, ctx);
    expect(action.type).toBe('proposeTrade');
    if (action.type !== 'proposeTrade') return;
    expect(action.offer.to).toBe(2);
    expect(action.offer.give.spaces).toEqual(['porto-3']);
    const next = applyAction(s, action, ctx);
    expect(chooseBotAction(next, ctx)).toEqual({ type: 'acceptTrade' });
  });
});
