// I tabelloni disponibili. Ognuno ha i suoi dati e i nomi inglesi delle caselle che si traducono
// (le vie e i quartieri sono nomi propri e restano in italiano, come sul tabellone grande).
// Le carte di base sono le stesse per tutti: puntano alle caselle per "ruolo" (vedi "targets" nei JSON).
// I tre tabelloni illustrati hanno in più 6 carte loro (cards.<id>.json), mescolate negli stessi mazzi.
import type { BoardData, Card } from '../engine/types';
import lagoCards from './cards.lago.json';
import alpiCards from './cards.alpi.json';
import ventiCards from './cards.venti.json';
import cittaJson from './board.json';
import cittaEn from './board.en.json';
import cittaEs from './board.es.json';
import valleJson from './board.valle.json';
import valleEn from './board.valle.en.json';
import valleEs from './board.valle.es.json';
import isolaJson from './board.isola.json';
import isolaEn from './board.isola.en.json';
import isolaEs from './board.isola.es.json';
import lagoJson from './board.lago.json';
import lagoEn from './board.lago.en.json';
import lagoEs from './board.lago.es.json';
import alpiJson from './board.alpi.json';
import alpiEn from './board.alpi.en.json';
import alpiEs from './board.alpi.es.json';
import ventiJson from './board.venti.json';
import ventiEn from './board.venti.en.json';
import ventiEs from './board.venti.es.json';

function withCards(data: BoardData, cards: Card[]): BoardData {
  return { ...data, cards };
}

export interface BoardChoice {
  id: string;
  data: BoardData;
  // nomi inglesi delle caselle, per id
  names: Record<string, string>;
  // nomi spagnoli delle caselle, per id
  namesEs?: Record<string, string>;
  // fatto con l'editor: i nomi stanno nei dati (data.title, nomi di caselle e quartieri)
  custom?: boolean;
  // I nomi del modello locale valgono anche per le etichette corte e le altre lingue.
  localNames?: boolean;
}

// I tabelloni da scegliere: i tre illustrati (Lago, Passo Alpino, Isola dei Venti, dicembre 2026).
export const BOARDS: BoardChoice[] = [
  { id: 'lago', data: withCards(lagoJson as BoardData, lagoCards.cards as Card[]), names: lagoEn as Record<string, string>, namesEs: lagoEs as Record<string, string> },
  { id: 'alpi', data: withCards(alpiJson as BoardData, alpiCards.cards as Card[]), names: alpiEn as Record<string, string>, namesEs: alpiEs as Record<string, string> },
  { id: 'venti', data: withCards(ventiJson as BoardData, ventiCards.cards as Card[]), names: ventiEn as Record<string, string>, namesEs: ventiEs as Record<string, string> },
];

// I nomi "Torino" scelti da Matteo sono quelli di tutte e tre le mappe (board.<id>.json), uguali per
// sito, telefoni e app. Qui sotto: le caselle di un modello "Torino" ritoccato con l'editor sulle tre mappe illustrate: nomi e tutta l'economia
// (prezzi, affitti, ipoteche, costo delle case), così le cifre restano coerenti tra loro. Gli id, i
// quartieri e la scena restano quelli della mappa. Se le cifre non reggono, valgono solo i nomi.
const MODEL_FIELDS = ['price', 'mortgage', 'rent', 'housePrice', 'diceMultiplier', 'amount', 'salary'];
// Stesse regole dell'editor (validateBoard), che qui non si può importare: dipende da questi dati.
const int = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
function soundFigures(s: Record<string, any>, own: Record<string, any>): boolean {
  const list = s.rent ?? s.diceMultiplier;
  return ['price', 'mortgage', 'housePrice', 'amount', 'salary'].every((k) => !(k in own) || int(s[k], 2000)) &&
    (!('price' in own) || (s.price > 0 && s.mortgage < s.price)) &&
    (!('housePrice' in own) || (s.housePrice > 0 && s.housePrice <= 1000)) &&
    (list === undefined || (Array.isArray(list) && list.length === (own.rent ?? own.diceMultiplier).length &&
      list.every((v, i) => int(v, 'rent' in own ? 5000 : 50) && (own.type !== 'property' || !i || v > list[i - 1]))));
}
// "Partenza:" (resto di "Partenza: Imbarcadero") diventa "Partenza".
const cleanName = (name: string) => name.replace(/\s*:\s*$/, '');
export function applyModel(data: BoardData, rows: unknown): BoardData | null {
  if (!Array.isArray(rows) || rows.length !== data.spaces.length ||
      !rows.every((r, i) => r?.type === data.spaces[i].type && typeof r.name === 'string' && r.name.length <= 40 && !/[<>&"`]/.test(r.name))) return null;
  const spaces = data.spaces.map((s, i) => ({
    ...s,
    ...Object.fromEntries(MODEL_FIELDS.filter((k) => k in s && rows[i][k] !== undefined).map((k) => [k, rows[i][k]])),
    name: cleanName(rows[i].name),
  })) as BoardData['spaces'];
  if (spaces.every((s, i) => soundFigures(s, data.spaces[i]))) return { ...data, spaces };
  return { ...data, spaces: data.spaces.map((s, i) => ({ ...s, name: cleanName(rows[i].name) })) };
}
const namesOf = (data: BoardData) => Object.fromEntries(data.spaces.map((s) => [s.id, s.name]));

if (import.meta.env?.MODE === 'desktop') {
  try {
    const saved = JSON.parse(localStorage.getItem('sdrogopoli-tabelloni') ?? '[]');
    const template = saved.findLast((item: { data?: BoardData }) => item.data?.title === 'Torino');
    const done = template && BOARDS.map(({ data }) => applyModel(data, template.data.spaces));
    // se è uguale a quello già dentro il gioco non serve: così restano anche i nomi in inglese e spagnolo
    if (done?.every(Boolean) && JSON.stringify(done[0].spaces) !== JSON.stringify(BOARDS[0].data.spaces)) {
      BOARDS.forEach((choice, i) => {
        choice.localNames = true;
        choice.data = done[i];
        choice.names = choice.namesEs = namesOf(done[i]);
      });
    }
  } catch { /* Archiviazione non disponibile. */ }
}

// I tabelloni di prima: non si scelgono più, ma restano per riprendere partite salvate, repliche e link vecchi.
export const LEGACY_BOARDS: BoardChoice[] = [
  { id: 'citta', data: cittaJson as BoardData, names: cittaEn as Record<string, string>, namesEs: cittaEs as Record<string, string> },
  { id: 'valle', data: valleJson as BoardData, names: valleEn as Record<string, string>, namesEs: valleEs as Record<string, string> },
  { id: 'isola', data: isolaJson as BoardData, names: isolaEn as Record<string, string>, namesEs: isolaEs as Record<string, string> },
];

// Tutti i tabelloni del gioco, anche quelli di prima (servono per i nomi delle caselle nei salvataggi).
export const ALL_BUILTIN_BOARDS: BoardChoice[] = [...BOARDS, ...LEGACY_BOARDS];

export const DEFAULT_BOARD = BOARDS[0].id;

// I tabelloni fatti con l'editor (salvati nel browser, arrivati da un link o dentro una partita).
let custom: BoardChoice[] = [];

export function customBoards(): BoardChoice[] {
  return custom;
}

// Aggiunge o sostituisce un tabellone fatto con l'editor. Chi lo chiama l'ha già controllato.
export function addCustomBoard(id: string, data: BoardData): BoardChoice {
  const choice: BoardChoice = { id, data, names: {}, custom: true };
  custom = [...custom.filter((b) => b.id !== id), choice];
  return choice;
}

export function removeCustomBoard(id: string): void {
  custom = custom.filter((b) => b.id !== id);
}

// Un tabellone di prima: si gioca ancora se arriva da un salvataggio, ma non si propone più.
export function isLegacyBoard(id: string | undefined | null): boolean {
  return LEGACY_BOARDS.some((b) => b.id === id);
}

export function isBuiltinBoard(id: string | undefined | null): boolean {
  return ALL_BUILTIN_BOARDS.some((b) => b.id === id);
}

// Il tabellone di chi ospita la partita (telefoni col QR, online) quando non è uno di quelli del gioco:
// fatto con l'editor, o una mappa con i nomi e le cifre di chi ospita. Vale finché si resta al tavolo.
let visiting: BoardChoice | null = null;
export function visitBoard(id: string | null, data?: BoardData): void {
  visiting = null;
  if (!id || !data) return;
  const own = BOARDS.find((b) => b.id === id);
  if (!own) {
    if (id.startsWith('mio-')) visiting = { id, data, names: {}, custom: true };
    return;
  }
  const mine = applyModel(own.data, data.spaces);
  if (mine) visiting = { id, data: { ...mine, startingMoney: data.startingMoney }, names: namesOf(mine), namesEs: namesOf(mine), localNames: true };
}

// Quello che serve agli altri dispositivi per disegnare questo tabellone (niente se ce l'hanno già).
export function boardForGuests(id: string, data: BoardData): BoardData | undefined {
  const choice = boardChoice(id);
  if (choice.id !== id || !(choice.custom || choice.localNames)) return undefined;
  const { cards: _cards, ...rest } = data;
  return rest;
}

// Il tabellone con questo id; se non esiste (salvataggio vecchio o rovinato) quello predefinito.
export function boardChoice(id: string | undefined | null): BoardChoice {
  if (visiting && visiting.id === id) return visiting;
  return ALL_BUILTIN_BOARDS.find((b) => b.id === id) ?? custom.find((b) => b.id === id) ?? BOARDS[0];
}
