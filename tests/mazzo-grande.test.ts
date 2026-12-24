// Prove della regola facoltativa "Mazzo grande" (A5):
// 8 carte originali per mazzo, tradotte in tre lingue, valore medio vicino a zero,
// regola spenta identica alla partita classica e salvataggi vecchi sempre apribili.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import bigJson from '../src/data/cards.big.json';
import { BOARDS, board, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, deckCards, findCard, readSave, targetSpace, typicalCardValue, type CardsData } from '../src/engine';
import { cardOption, cardText, loadLang } from '../src/i18n';

const bigCards = bigJson as CardsData;
const CLASSIC: Record<string, number[]> = {
  gain: [10, 20, 25, 45, 50, 100, 150, 200],
  pay: [15, 50, 100, 150],
  payEachPlayer: [50],
  collectFromEachPlayer: [10, 50],
  moveBy: [-3],
};
const CLASSIC_REPAIRS = ['25/100', '40/115'];

describe('Mazzo grande (A5)', () => {
  const indexOf = (id: string) => board.spaces.findIndex((sp) => sp.id === targetSpace(board, id));
  const salary = (board.spaces.find((sp) => sp.type === 'start') as { salary: number }).salary;

  it('ha 8 carte originali per ciascun mazzo, in maggioranza a scelta, senza importi del classico', () => {
    for (const deck of ['sorte', 'quartiere'] as const) {
      const list = bigCards.cards.filter((c) => c.deck === deck);
      expect(list).toHaveLength(8);
      const choices = list.filter((c) => c.effect.kind === 'choice');
      expect(choices.length).toBeGreaterThanOrEqual(5);
    }

    const ids = bigCards.cards.map((c) => c.id);
    expect(new Set(ids).size).toBe(16);
    const baseIds = new Set(cards.cards.map((c) => c.id));
    for (const id of ids) expect(baseIds.has(id)).toBe(false);

    const effects = bigCards.cards.flatMap((c) =>
      c.effect.kind === 'choice' ? c.effect.options.map((o) => ({ id: c.id, effect: o.effect })) : [{ id: c.id, effect: c.effect }],
    );
    for (const { id, effect } of effects) {
      const e = effect as { kind: string; amount?: number; steps?: number; perHouse?: number; perHotel?: number; space?: string };
      const value = e.amount ?? e.steps;
      if (value !== undefined) expect(CLASSIC[e.kind] ?? [], id).not.toContain(value);
      if (e.kind === 'repairs') expect(CLASSIC_REPAIRS, id).not.toContain(`${e.perHouse}/${e.perHotel}`);
      if (e.kind === 'moveTo' && e.space) {
        for (const b of BOARDS) {
          expect(b.data.spaces.some((sp) => sp.id === targetSpace(b.data, e.space!)), `${id}/${b.id}`).toBe(true);
        }
      }
    }
  });

  it('mantiene il valore medio vicino a zero sia sulle 8 carte nuove sia sui mazzi completi', () => {
    for (const deck of ['sorte', 'quartiere'] as const) {
      const extra = bigCards.cards.filter((c) => c.deck === deck).map((c) => typicalCardValue(c.effect, salary, indexOf));
      const extraMean = extra.reduce((a, b) => a + b, 0) / extra.length;
      expect(Math.abs(extraMean), `${deck} extra: ${extraMean.toFixed(1)}`).toBeLessThanOrEqual(8);

      const full = deckCards(cards, deck, true).map((c) => typicalCardValue(c.effect, salary, indexOf));
      const fullMean = full.reduce((a, b) => a + b, 0) / full.length;
      expect(Math.abs(fullMean), `${deck} completo: ${fullMean.toFixed(1)}`).toBeLessThanOrEqual(12);
    }
  });

  it('tutte le 16 carte e le loro opzioni sono tradotte in italiano, inglese e spagnolo', async () => {
    await Promise.all([loadLang('en'), loadLang('es')]);
    for (const card of bigCards.cards) {
      const itText = cardText(card.id, 'it');
      const enText = cardText(card.id, 'en');
      const esText = cardText(card.id, 'es');
      expect(itText).not.toBe(card.id);
      expect(enText).not.toBe(card.id);
      expect(esText).not.toBe(card.id);
      expect(enText).not.toBe(itText);
      expect(esText).not.toBe(itText);
      if (card.effect.kind === 'choice') {
        for (let i = 0; i < card.effect.options.length; i++) {
          const itOpt = cardOption(card.id, i, 'it');
          const enOpt = cardOption(card.id, i, 'en');
          const esOpt = cardOption(card.id, i, 'es');
          expect(enOpt).not.toBe(itOpt);
          expect(esOpt).not.toBe(itOpt);
        }
      }
    }
  });

  it('con bigDeck spento i mazzi sono identici al classico; con bigDeck acceso si gioca fino in fondo', () => {
    const ctx = { board, cards };
    const classic = createGame(['Ada', 'Bea'], ctx, {}, 77);
    expect(classic.decks.sorte.some((id) => id.startsWith('big-'))).toBe(false);
    expect(classic.decks.quartiere.some((id) => id.startsWith('big-'))).toBe(false);

    const big = createGame(
      [
        { name: 'Ada', isBot: true },
        { name: 'Bea', isBot: true },
        { name: 'Ciro', isBot: true },
      ],
      ctx,
      { bigDeck: true, maxRounds: 20 },
      77,
    );
    expect(big.decks.sorte.filter((id) => id.startsWith('big-'))).toHaveLength(8);
    expect(big.decks.quartiere.filter((id) => id.startsWith('big-'))).toHaveLength(8);
    for (const id of bigCards.cards.map((c) => c.id)) expect(findCard(cards, id)?.id).toBe(id);

    let s = big;
    let steps = 0;
    while (s.phase !== 'gameOver' && steps++ < 5000) {
      s = applyAction(s, chooseBotAction(s, ctx), ctx);
    }
    expect(s.phase).toBe('gameOver');
  });

  it('i salvataggi vecchi senza bigDeck continuano ad aprirsi', () => {
    const ctx = { board, cards };
    const raw = JSON.parse(readFileSync(resolve('tests/fixtures/salvataggio-v1.json'), 'utf8'));
    const file = readSave(raw, ctx, 123);
    expect(file).not.toBeNull();
    expect(file!.state.rules.bigDeck).toBeFalsy();
  });
});
