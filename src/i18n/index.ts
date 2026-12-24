// Lingue del gioco. Tutte le frasi stanno in un file per lingua (it.ts, en.ts, es.ts); qui si sceglie
// la lingua e si compongono le frasi con i loro valori ({name}, {amount}, ...).
// I nomi delle vie e dei quartieri sono nomi propri della città e restano in italiano; le altre
// caselle (Partenza, Caserma, fermate...) e le carte hanno la traduzione in src/data/*.en.json e *.es.json.
import { bigCard } from '../engine/cards';
import { ALL_BUILTIN_BOARDS, board, cantiereCards, cards, currentChoice } from '../data';
import { it, type MsgKey } from './it';
import type { LangPack } from './packs';
import type { Card } from '../engine/types';

export type { MsgKey } from './it';
export type Lang = 'it' | 'en' | 'es';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'it', label: 'Italiano' },
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
];

export type Params = Record<string, string | number>;
// Una frase da comporre al momento, nella lingua di chi la legge (registro, errori).
export interface Message {
  k: MsgKey;
  p?: Params;
}

// Le carte di base, quelle del Cantiere e quelle proprie dei tabelloni illustrati.
const ALL_CARDS = [...cards.cards, ...cantiereCards.cards, ...ALL_BUILTIN_BOARDS.flatMap((b) => b.data.cards ?? [])];
type CardTexts = Record<string, { text: string; options?: string[] }>;
// L'italiano è sempre pronto; inglese e spagnolo si caricano a parte (loadLang) per alleggerire
// l'avvio. Finché una lingua non è arrivata, le frasi escono in italiano.
const CATALOGS: Partial<Record<Lang, Record<MsgKey, string>>> = { it };
const italianText = (c: Card): CardTexts[string] => ({ text: c.text, options: c.effect.kind === 'choice' ? c.effect.options.map((o) => o.label) : undefined });
const CARD_TEXT: Partial<Record<Lang, CardTexts>> = {
  it: Object.fromEntries(ALL_CARDS.map((c) => [c.id, italianText(c)])),
};
// Divisione in sillabe propria di una lingua (oggi solo l'inglese), usata da tileCaption.ts.
export const HYPHENATE: Partial<Record<Lang, (word: string) => string>> = {};
const loading: Partial<Record<Lang, Promise<void>>> = {};
// Evento della pagina quando una lingua caricata a parte è pronta (lo stesso del cambio lingua).
export const LANG_READY_EVENT = 'sdrogopoli-lingua';

export function isLangReady(lang: Lang): boolean {
  return !!CATALOGS[lang];
}

// Carica le frasi e le carte di una lingua (una volta sola).
export function loadLang(lang: Lang): Promise<void> {
  if (CATALOGS[lang]) return Promise.resolve();
  loading[lang] ??= import('./packs').then(async (m) => {
    const pack: LangPack = await m.loadPack(lang as Exclude<Lang, 'it'>);
    CATALOGS[lang] = pack.messages;
    CARD_TEXT[lang] = pack.cards;
    if (pack.hyphenate) HYPHENATE[lang] = pack.hyphenate;
  });
  return loading[lang]!;
}

let current: Lang = 'it';

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  // lingua non ancora caricata: appena arriva la pagina si riscrive (stesso evento del cambio lingua)
  if (!CATALOGS[lang]) {
    void loadLang(lang).then(() => {
      if (current === lang && typeof window !== 'undefined') window.dispatchEvent(new Event(LANG_READY_EVENT));
    });
  }
}

// Lingua del browser: la prima lingua supportata tra quelle preferite, altrimenti inglese.
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const base = l.toLowerCase().slice(0, 2);
    if (base === 'it' || base === 'en' || base === 'es') return base;
  }
  return 'en';
}

// I nomi delle caselle di tutti i tabelloni insieme: gli id sono diversi da un tabellone all'altro,
// così una riga del registro si legge anche se riguarda una partita su un altro tabellone.
const SPACE_NAMES: Record<Lang, Record<string, string>> = {
  it: Object.fromEntries(ALL_BUILTIN_BOARDS.flatMap((b) => b.data.spaces.map((sp) => [sp.id, sp.name]))),
  en: Object.assign({}, ...ALL_BUILTIN_BOARDS.map((b) => b.names)) as Record<string, string>,
  es: Object.assign({}, ...ALL_BUILTIN_BOARDS.map((b) => b.namesEs ?? {})) as Record<string, string>,
};

// Nomi dei quartieri di tutti i tabelloni (restano in italiano: sono nomi propri).
const GROUP_NAMES: Record<string, string> = Object.fromEntries(ALL_BUILTIN_BOARDS.flatMap((b) => b.data.groups.map((g) => [g.id, g.name])));

// Il ruolo a cui punta una carta ("lusso") diventa la casella del tabellone in uso.
const targetsOf = (c: Card): [string, string][] => {
  if (c.effect.kind === 'moveTo') return [[c.id, c.effect.space]];
  if (c.effect.kind === 'choice') {
    return c.effect.options.flatMap((o, i): [string, string][] => (o.effect.kind === 'moveTo' ? [[`${c.id}#${i}`, o.effect.space]] : []));
  }
  return [];
};
const CARD_TARGET: Record<string, string> = Object.fromEntries(ALL_CARDS.flatMap(targetsOf));

// Le carte del Mazzo grande arrivano dopo l'avvio: il loro testo italiano si aggiunge la prima volta che serve.
function italianCard(cardId: string): CardTexts[string] | undefined {
  const known = CARD_TEXT.it![cardId];
  if (known) return known;
  const late = bigCard(cardId);
  if (!late) return undefined;
  Object.assign(CARD_TARGET, Object.fromEntries(targetsOf(late)));
  return (CARD_TEXT.it![cardId] = italianText(late));
}

export function spaceName(spaceId: string, lang: Lang = current): string {
  // un tabellone fatto con l'editor ha i nomi suoi, in una lingua sola, anche se riusa gli id
  if (currentChoice().custom) {
    const own = board.spaces.find((sp) => sp.id === spaceId)?.name;
    if (own) return own;
  }
  return SPACE_NAMES[lang][spaceId] ?? SPACE_NAMES.it[spaceId] ?? spaceId;
}

// La prigione si chiama come la sua casella ("Mazzini Bar"), senza la nota tra parentesi: {jail} nelle frasi.
// Il nome può arrivare da un tabellone dell'editor e finisce anche nell'HTML: via i segni che aprono un tag.
export function jailName(lang: Lang = current): string {
  const id = board.spaces.find((sp) => sp.type === 'jail')?.id;
  return id ? spaceName(id, lang).replace(/\s*\([^)]*\)\s*$/, '').replace(/[<>"`]/g, '') : '';
}
const withJail = (raw: string, lang: Lang): string => {
  const name = jailName(lang);
  return raw.replace(/ a \{jail\}/, lang === 'it' && /^[AÀ]/i.test(name) ? ` ad ${name}` : ` a ${name}`).replace('{jail}', name);
};

export function groupName(groupId: string): string {
  if (currentChoice().custom) {
    const own = board.groups.find((g) => g.id === groupId)?.name;
    if (own) return own;
  }
  return GROUP_NAMES[groupId] ?? groupId;
}

// Il nome di un tabellone: quelli del gioco nelle traduzioni, quelli dell'editor nei loro dati.
export function boardTitle(id: string, data?: { title?: string }, lang: Lang = current): string {
  if (data?.title) return data.title;
  return format(lang, `board.${id}` as MsgKey);
}

export function deckName(deck: string, lang: Lang = current): string {
  if (deck === 'cantiere') return format(lang, 'deck.cantiere');
  return format(lang, deck === 'sorte' ? 'deck.sorte' : 'deck.quartiere');
}

export function cardText(cardId: string, lang: Lang = current): string {
  const italian = italianCard(cardId);
  const raw = withJail(CARD_TEXT[lang]?.[cardId]?.text ?? italian?.text ?? cardId, lang);
  // alcune carte nominano la casella dove mandano: cambia col tabellone, quindi si scrive al momento
  if (!raw.includes('{space}')) return raw;
  const role = CARD_TARGET[cardId];
  return raw.replace('{space}', spaceName(board.targets?.[role] ?? role, lang));
}

export function cardOption(cardId: string, option: number, lang: Lang = current): string {
  const italian = italianCard(cardId);
  const raw = withJail(CARD_TEXT[lang]?.[cardId]?.options?.[option] ?? italian?.options?.[option] ?? String(option + 1), lang);
  if (!raw.includes('{space}')) return raw;
  const role = CARD_TARGET[`${cardId}#${option}`];
  return role ? raw.replace('{space}', spaceName(board.targets?.[role] ?? role, lang)) : raw;
}

// Valori con un significato: {space} è l'id di una casella, {group} di un quartiere,
// {card} di una carta, {choice} è "idCarta#numeroOpzione". Gli altri si scrivono così come sono.
function value(name: string, v: string | number | undefined, lang: Lang): string {
  if (name === 'jail') return jailName(lang);
  if (v === undefined) return `{${name}}`;
  const s = String(v);
  if (name === 'space') return spaceName(s, lang);
  if (name === 'group') return groupName(s);
  if (name === 'landmark') return format(lang, `landmark.${s}` as MsgKey);
  if (name === 'card') return cardText(s, lang);
  if (name === 'choice') {
    const [id, i] = s.split('#');
    return cardOption(id, Number(i), lang);
  }
  return s;
}

// Gli eventi di quartiere hanno un nome a tema sulle mappe che ce l'hanno (regata sul Lago, neve
// sulle Alpi…): stessa regola, frase diversa. "event.festa" diventa "event.lago.festa" se esiste.
const THEMED_EVENT = /^(log\.)?event\.(festa|lavori|mercatino|manutenzione)$/;
export function themedKey(key: string, boardId: string = currentChoice().id): string {
  if (!THEMED_EVENT.test(key)) return key;
  const themed = key.replace('event.', `event.${boardId}.`);
  return Object.hasOwn(it, themed) ? themed : key;
}

export function format(lang: Lang, rawKey: MsgKey, params?: Params): string {
  const key = themedKey(rawKey) as MsgKey;
  // la chiave può arrivare dalla rete o da un salvataggio: se non è nota si mostra così com'è
  const template = String((Object.hasOwn(it, key) ? CATALOGS[lang]?.[key] ?? it[key] : null) ?? key);
  const out = template.replace(/\{(\w+)\}/g, (_, name: string) => value(name, params?.[name], lang));
  if (lang !== 'it' || !/(^|[\s(])a \{\w+\}/.test(template)) return out;
  // "a" davanti a un nome che inizia per A diventa "ad" (Tocca ad Ada): solo dove il nome viene da un valore
  return template.replace(/(^|[\s(])a \{(\w+)\}|\{(\w+)\}/g, (_m, pre: string | undefined, a?: string, b?: string) => {
    const name = (a ?? b)!;
    const v = value(name, params?.[name], lang);
    if (a === undefined) return v;
    return `${pre}${/^(<[^>]*>|\s)*[AaÀà]/.test(v) ? 'ad' : 'a'} ${v}`;
  });
}

// La frase nella lingua scelta.
export function t(key: MsgKey, params?: Params): string {
  return format(current, key, params);
}

// Singolare e plurale: usa la chiave "….one" quando n è 1, altrimenti "….other".
export function tn(key: string, n: number, params?: Params): string {
  return t(`${key}.${n === 1 ? 'one' : 'other'}` as MsgKey, { n, ...params });
}

// Una riga del registro: le partite vecchie hanno righe già scritte in italiano.
export function text(line: string | Message): string {
  if (line && typeof line === 'object') return format(current, line.k, line.p && typeof line.p === 'object' ? line.p : undefined);
  return String(line ?? '');
}
