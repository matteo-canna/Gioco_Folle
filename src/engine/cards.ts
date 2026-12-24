// Valore in soldi di un effetto di carta: serve al computer per scegliere tra due opzioni
// e ai test per controllare che i mazzi siano equilibrati (valore medio vicino a zero).
import cantiereJson from '../data/cards.cantiere.json';
import type { BoardData, Card, CardEffect, CardsData, DeckId } from './types';

export const cantiereCardsData = cantiereJson as CardsData;

// Carte del Mazzo grande: arrivano con cityRules.ts, caricato a parte (vedi needsCityCode in cityHooks.ts).
let bigCards: Card[] = [];
export function installBigCards(data: CardsData): void {
  bigCards = data.cards;
}
export function bigCard(id: string): Card | undefined {
  return bigCards.find((c) => c.id === id);
}

// Carte di un mazzo: per "cantiere" usa quelle nel contesto o il mazzo predefinito in src/data.
// Con includeBig aggiunge le 8 carte facoltative del "Mazzo grande" (regola bigDeck).
export function deckCards(data: CardsData, deck: DeckId, includeBig = false): Card[] {
  const found = data.cards.filter((c) => c.deck === deck);
  if (found.length === 0 && deck === 'cantiere') return cantiereCardsData.cards;
  if (!includeBig || (deck !== 'sorte' && deck !== 'quartiere')) return found;
  const known = new Set(found.map((c) => c.id));
  if (!bigCards.length) throw new Error('ensureCityRules'); // carte non ancora caricate
  const extra = bigCards.filter((c) => c.deck === deck && !known.has(c.id));
  return [...found, ...extra];
}

// Le carte della partita: quelle di base più quelle proprie del tabellone (se ne ha).
// Il risultato si ricorda per ogni coppia mazzi-tabellone, così non si ricrea a ogni mossa.
const merged = new WeakMap<CardsData, WeakMap<BoardData, CardsData>>();
export function gameCards(ctx: { cards: CardsData; board: BoardData }): CardsData {
  const extra = ctx.board.cards;
  if (!extra?.length) return ctx.cards;
  let byBoard = merged.get(ctx.cards);
  if (!byBoard) merged.set(ctx.cards, (byBoard = new WeakMap()));
  let out = byBoard.get(ctx.board);
  if (!out) {
    const known = new Set(ctx.cards.cards.map((c) => c.id));
    out = { ...ctx.cards, cards: [...ctx.cards.cards, ...extra.filter((c) => !known.has(c.id))] };
    byBoard.set(ctx.board, out);
  }
  return out;
}

// Trova una carta per id nel contesto della partita, nel mazzo Cantiere o nel Mazzo grande.
export function findCard(data: CardsData, id: string | null | undefined): Card | undefined {
  if (!id) return undefined;
  return data.cards.find((c) => c.id === id) ?? cantiereCardsData.cards.find((c) => c.id === id) ?? bigCard(id);
}

export interface CardValueContext {
  // avversari ancora in gioco
  others: number;
  // case e palazzi posseduti
  houses: number;
  hotels: number;
  salary: number;
  // indice della casella attuale e numero di caselle (per sapere se si passa dalla Partenza)
  position: number;
  size: number;
  indexOf: (spaceId: string) => number;
  // a fine partita restare in Caserma conviene (si incassano affitti senza rischiare)
  jailIsSafe: boolean;
}

export function cardValue(effect: CardEffect, c: CardValueContext): number {
  switch (effect.kind) {
    case 'gain':
      return effect.amount;
    case 'pay':
      return -effect.amount;
    case 'payEachPlayer':
      return -effect.amount * c.others;
    case 'collectFromEachPlayer':
      return effect.amount * c.others;
    case 'repairs':
      return -(effect.perHouse * c.houses + effect.perHotel * c.hotels);
    case 'goToJail':
      return c.jailIsSafe ? 20 : -60;
    case 'getOutOfJailFree':
      return 40;
    case 'moveTo': {
      const target = c.indexOf(effect.space);
      // si va sempre avanti: si passa dalla Partenza se la meta è "dietro"
      return target <= c.position || target === 0 ? c.salary : 0;
    }
    case 'moveBy':
      return effect.steps > 0 && c.position + effect.steps >= c.size ? c.salary : 0;
    case 'moveToNearest':
      return 0;
    case 'choice':
      return Math.max(...effect.options.map((o) => cardValue(o.effect, c)));
  }
}

// Valore "medio" senza una partita: 3 avversari, 2 case, a metà tabellone.
export function typicalCardValue(effect: CardEffect, salary = 200, indexOf: (id: string) => number = () => 0): number {
  return cardValue(effect, { others: 3, houses: 2, hotels: 0, salary, position: 20, size: 40, indexOf, jailIsSafe: false });
}
