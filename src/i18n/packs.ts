// Inglese e spagnolo: frasi e testi delle carte, caricati a parte da loadLang (index.ts) così
// all'avvio si scarica solo l'italiano. Ogni lingua è un pezzo separato.
import type { MsgKey } from './it';

export interface LangPack {
  messages: Record<MsgKey, string>;
  cards: Record<string, { text: string; options?: string[] }>;
  // divisione in sillabe delle parole di questa lingua, se ne ha una sua
  hyphenate?: (word: string) => string;
}

type Cards = Record<string, { text: string; options?: string[] }>;

export async function loadPack(lang: 'en' | 'es'): Promise<LangPack> {
  if (lang === 'en') {
    const [{ en }, { hyphenateEnglishWord }, base, big, lago, alpi, venti, cantiere] = await Promise.all([
      import('./en'),
      import('./hyphensEn'),
      import('../data/cards.en.json'),
      import('../data/cards.big.en.json'),
      import('../data/cards.lago.en.json'),
      import('../data/cards.alpi.en.json'),
      import('../data/cards.venti.en.json'),
      import('../data/cards.cantiere.en.json'),
    ]);
    return { hyphenate: hyphenateEnglishWord, messages: en, cards: { ...(base.default as Cards), ...(big.default as Cards), ...(cantiere.default as Cards), ...(lago.default as Cards), ...(alpi.default as Cards), ...(venti.default as Cards) } };
  }
  const [{ es }, base, big, lago, alpi, venti, cantiere] = await Promise.all([
    import('./es'),
    import('../data/cards.es.json'),
    import('../data/cards.big.es.json'),
    import('../data/cards.lago.es.json'),
    import('../data/cards.alpi.es.json'),
    import('../data/cards.venti.es.json'),
    import('../data/cards.cantiere.es.json'),
  ]);
  return { messages: es, cards: { ...(base.default as Cards), ...(big.default as Cards), ...(cantiere.default as Cards), ...(lago.default as Cards), ...(alpi.default as Cards), ...(venti.default as Cards) } };
}
