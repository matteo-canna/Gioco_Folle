// Carte proprie dei tre tabelloni illustrati: 6 per mappa (3 Sorte e 3 Quartiere), mescolate nei
// mazzi di base solo quando si gioca su quella mappa.
import { describe, expect, it } from 'vitest';
import { boardChoice, BOARDS, cards } from '../src/data';
import {
  applyAction,
  chooseBotAction,
  createGame,
  gameCards,
  findCard,
  typicalCardValue,
  validateBoard,
  type CardEffect,
  type GameContext,
} from '../src/engine';
import { cardOption, cardText, setLang } from '../src/i18n';
import lagoEn from '../src/data/cards.lago.en.json';
import lagoEs from '../src/data/cards.lago.es.json';
import alpiEn from '../src/data/cards.alpi.en.json';
import alpiEs from '../src/data/cards.alpi.es.json';
import ventiEn from '../src/data/cards.venti.en.json';
import ventiEs from '../src/data/cards.venti.es.json';

const TRANSLATIONS: Record<string, [Record<string, { text: string; options?: string[] }>, Record<string, { text: string; options?: string[] }>]> = {
  lago: [lagoEn, lagoEs],
  alpi: [alpiEn, alpiEs],
  venti: [ventiEn, ventiEs],
};
const BOTS = ['A', 'B', 'C', 'D'].map((name) => ({ name, isBot: true }));

function targets(e: CardEffect): string[] {
  if (e.kind === 'moveTo') return [e.space];
  if (e.kind === 'choice') return e.options.flatMap((o) => targets(o.effect));
  return [];
}

describe('carte proprie delle mappe', () => {
  it('ogni mappa giocabile ha 6 carte sue, 3 per mazzo, con id nuovi', () => {
    const base = new Set(cards.cards.map((c) => c.id));
    const seen = new Set<string>();
    for (const b of BOARDS) {
      const own = b.data.cards ?? [];
      expect(own, b.id).toHaveLength(6);
      expect(own.filter((c) => c.deck === 'sorte'), b.id).toHaveLength(3);
      expect(own.filter((c) => c.deck === 'quartiere'), b.id).toHaveLength(3);
      for (const c of own) {
        expect(base.has(c.id) || seen.has(c.id), c.id).toBe(false);
        seen.add(c.id);
      }
    }
  });

  it('le carte "vai a" puntano a caselle della loro mappa', () => {
    for (const b of BOARDS) {
      const ids = new Set(b.data.spaces.map((s) => s.id));
      for (const c of b.data.cards ?? []) for (const id of targets(c.effect)) expect(ids.has(id), `${c.id} → ${id}`).toBe(true);
    }
  });

  it('hanno la traduzione inglese e spagnola, con le stesse opzioni', () => {
    for (const b of BOARDS) {
      const [en, es] = TRANSLATIONS[b.id];
      for (const c of b.data.cards ?? []) {
        const n = c.effect.kind === 'choice' ? c.effect.options.length : undefined;
        for (const tr of [en, es]) {
          expect(tr[c.id]?.text, c.id).toBeTruthy();
          expect(tr[c.id]?.options?.length, c.id).toBe(n);
        }
      }
    }
  });

  it('il testo si compone con il nome della casella in ogni lingua', () => {
    setLang('it');
    expect(cardOption('lg-sorte-19', 0)).toContain('Pontile delle Ninfee');
    expect(cardText('lg-sorte-18')).not.toContain('{space}');
    setLang('en');
    expect(cardText('al-sorte-18')).toContain('quartz');
    setLang('it');
  });

  it('nessuna mappa diventa troppo generosa o troppo cara', () => {
    for (const b of BOARDS) {
      const idx = (id: string) => b.data.spaces.findIndex((s) => s.id === id);
      const total = (b.data.cards ?? []).reduce((sum, c) => sum + typicalCardValue(c.effect, 200, idx), 0);
      expect(Math.abs(total), b.id).toBeLessThanOrEqual(150);
    }
  });

  it('entrano nei mazzi solo sulla loro mappa', () => {
    for (const b of BOARDS) {
      const ctx: GameContext = { board: b.data, cards };
      const s = createGame(['A', 'B'], ctx, {}, 7);
      const own = (b.data.cards ?? []).map((c) => c.id);
      const all = [...s.decks.sorte, ...s.decks.quartiere];
      for (const id of own) expect(all, b.id).toContain(id);
      expect(s.decks.sorte).toHaveLength(19);
      expect(findCard(gameCards(ctx), own[0])?.id).toBe(own[0]);
    }
    const citta: GameContext = { board: boardChoice('citta').data, cards };
    const s = createGame(['A', 'B'], citta, {}, 7);
    expect(s.decks.sorte).toHaveLength(16);
    expect(gameCards(citta)).toBe(cards);
  });

  it('un tabellone fatto con l\'editor non si porta dietro le carte della mappa', () => {
    const check = validateBoard(structuredClone(boardChoice('lago').data), cards);
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.data.cards).toBeUndefined();
  });

  it('partite tra computer su ogni mappa pescano le carte nuove e finiscono', () => {
    for (const b of BOARDS) {
      const ctx: GameContext = { board: b.data, cards };
      const own = new Set((b.data.cards ?? []).map((c) => c.id));
      let drawn = 0;
      for (let seed = 1; seed <= 4; seed++) {
        let s = createGame(BOTS, ctx, {}, seed);
        let steps = 0;
        while (s.phase !== 'gameOver' && steps < 3000) {
          const before = s.decks.sorte[0];
          const beforeQ = s.decks.quartiere[0];
          s = applyAction(s, chooseBotAction(s, ctx), ctx);
          if (s.decks.sorte[0] !== before && own.has(before)) drawn++;
          if (s.decks.quartiere[0] !== beforeQ && own.has(beforeQ)) drawn++;
          for (const p of s.players) if (!p.bankrupt && s.phase === 'roll') expect(Number.isFinite(p.money)).toBe(true);
          steps++;
        }
        expect(s.phase, `${b.id} seme ${seed}`).toBe('gameOver');
      }
      expect(drawn, b.id).toBeGreaterThan(0);
    }
  }, 30000);
});
