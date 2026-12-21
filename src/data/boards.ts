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

// Il laboratorio sovrappone le sole etichette e cifre visibili. Le partite mantengono
// gli id della propria mappa, inclusi i bersagli delle carte e la scena illustrata.
if (import.meta.env.MODE === 'desktop') {
  type Label = { type: string; name: string; price?: number; amount?: number; salary?: number };
  let labels: Label[] | undefined;
  try {
    const saved = JSON.parse(localStorage.getItem('sdrogopoli-tabelloni') ?? '[]');
    const template = saved.findLast((item: {data?:BoardData}) => item.data?.title === 'Torino');
    const rows = template?.data?.spaces;
    if (Array.isArray(rows) && rows.every(s=>typeof s?.name==='string' && s.name.length<=40 &&
        !/[<>&"`]/.test(s.name) && ['price','amount','salary'].every(k=>s[k]===undefined ||
        Number.isInteger(s[k]) && s[k]>=0 && s[k]<=2000))) labels=rows;
  } catch { /* Archiviazione non disponibile. */ }
  const preset = labels;
  if (preset && BOARDS.every(({data}) => data.spaces.length === preset.length &&
      data.spaces.every((s, i) => s.type === preset[i].type))) {
    for (const choice of BOARDS) {
      choice.localNames = true;
      const spaces = choice.data.spaces.map((s, i) => {
        const {name, price, amount, salary} = preset[i];
        if ('price' in s) return {...s, name, price: price ?? s.price};
        if (s.type === 'tax') return {...s, name, amount: amount ?? s.amount};
        if (s.type === 'start') return {...s, name, salary: salary ?? s.salary};
        return {...s, name};
      });
      choice.data = {...choice.data, spaces};
      choice.names = choice.namesEs = Object.fromEntries(spaces.map(s => [s.id, s.name]));
    }
  }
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

// Il tabellone con questo id; se non esiste (salvataggio vecchio o rovinato) quello predefinito.
export function boardChoice(id: string | undefined | null): BoardChoice {
  return ALL_BUILTIN_BOARDS.find((b) => b.id === id) ?? custom.find((b) => b.id === id) ?? BOARDS[0];
}
