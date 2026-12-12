// "Il tuo stile di gioco": dopo qualche partita il profilo dice che tipo di giocatore sei,
// usando gli stessi cinque caratteri dei computer (costruttore, collezionista, prudente, mercante,
// equilibrato). Modulo puro: niente DOM e niente archiviazione.
import type { BotStyle, PlayerStats } from '../engine';

// Totali sommati di partita in partita (campo facoltativo "style" del profilo).
export interface StyleTotals {
  games: number;
  bought: number;
  built: number;
  trades: number;
  rentPaid: number;
  rentReceived: number;
  jailVisits: number;
  // contanti e patrimonio a fine partita (o al momento del fallimento: 0)
  cash: number;
  worth: number;
}

// Partite che servono prima di dare un giudizio.
export const STYLE_MIN_GAMES = 3;

// Valori di una partita "media", misurati il 12 dic 2026 con 36 partite tra computer normali
// (4 giocatori, Classica, Lago/Passo Alpino/Isola dei Venti): vie comprate 7,2, case 12,3, scambi 1,8.
// Uno stile si riconosce quando un'abitudine si scosta dalla media di almeno STYLE_MARGIN volte.
export const TYPICAL = { bought: 7, built: 12, trades: 1.8 } as const;
export const STYLE_MARGIN = 1.3;

export function emptyStyle(): StyleTotals {
  return { games: 0, bought: 0, built: 0, trades: 0, rentPaid: 0, rentReceived: 0, jailVisits: 0, cash: 0, worth: 0 };
}

// Aggiunge una partita conclusa.
export function recordStyle(prev: StyleTotals | undefined, stats: PlayerStats, cash: number, worth: number): StyleTotals {
  const s = prev ? { ...prev } : emptyStyle();
  s.games++;
  s.bought += stats.bought;
  s.built += stats.built;
  s.trades += stats.trades;
  s.rentPaid += stats.rentPaid;
  s.rentReceived += stats.rentReceived;
  s.jailVisits += stats.jailVisits;
  s.cash += Math.max(0, Math.round(cash));
  s.worth += Math.max(0, Math.round(worth));
  return s;
}

// Somma due profili (stesso criterio dei contatori del profilo: partite di due dispositivi).
export function mergeStyle(a?: StyleTotals, b?: StyleTotals): StyleTotals | undefined {
  if (!a) return b && { ...b };
  if (!b) return { ...a };
  const out = emptyStyle();
  for (const k of Object.keys(out) as (keyof StyleTotals)[]) out[k] = a[k] + b[k];
  return out;
}

// Legge i totali salvati scartando valori strani (file vecchi o modificati a mano).
export function parseStyle(raw: unknown): StyleTotals | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out = emptyStyle();
  for (const k of Object.keys(out) as (keyof StyleTotals)[]) {
    const n = Number(o[k]);
    out[k] = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  }
  return out.games > 0 ? out : undefined;
}

export interface PlayStyle {
  // null finché non ci sono abbastanza partite
  style: BotStyle | null;
  games: number;
  // partite che mancano per scoprirlo
  missing: number;
  // medie per partita, per la scheda
  perGame: { bought: number; built: number; trades: number; rentReceived: number; rentPaid: number };
  // quota dei contanti sul patrimonio a fine partita (0-1)
  cashShare: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function playStyle(t: StyleTotals | undefined): PlayStyle {
  const s = t ?? emptyStyle();
  const g = Math.max(1, s.games);
  const perGame = {
    bought: round1(s.bought / g),
    built: round1(s.built / g),
    trades: round1(s.trades / g),
    rentReceived: Math.round(s.rentReceived / g),
    rentPaid: Math.round(s.rentPaid / g),
  };
  const cashShare = s.worth > 0 ? s.cash / s.worth : 0;
  const base = { games: s.games, missing: Math.max(0, STYLE_MIN_GAMES - s.games), perGame, cashShare: round1(cashShare * 100) / 100 };
  if (s.games < STYLE_MIN_GAMES) return { style: null, ...base };
  // quanto ogni abitudine supera la partita media; vince la più marcata
  const scores: [BotStyle, number][] = [
    ['costruttore', perGame.built / TYPICAL.built],
    ['collezionista', perGame.bought / TYPICAL.bought],
    ['mercante', perGame.trades / TYPICAL.trades],
    // prudente: compra e costruisce meno della media (conta la meno marcata delle due)
    ['prudente', Math.min(TYPICAL.bought / Math.max(perGame.bought, 0.5), TYPICAL.built / Math.max(perGame.built, 0.5))],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  const [best, score] = scores[0];
  return { style: score >= STYLE_MARGIN ? best : 'equilibrato', ...base };
}
