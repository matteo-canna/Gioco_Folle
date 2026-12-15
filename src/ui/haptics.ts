// Vibrazioni (ciclo 3, L6): piccoli segnali sul telefono nei momenti che contano per chi lo tiene
// in mano. Usa navigator.vibrate dove esiste (Android; su iPhone Safari non vibra e non succede
// nulla). Accese di serie sui telefoni, spente sui computer; preferenza "sdrogopoli-vibrazioni".
// Al massimo una vibrazione ogni 300 ms: una cascata di battute non diventa un ronzio.
import type { Beat, HapticEvent } from '../contracts/cycle3';
import { HAPTIC_EVENTS } from '../contracts/cycle3';

export { HAPTIC_EVENTS };
export type { HapticEvent };

export const PREF_HAPTICS = 'sdrogopoli-vibrazioni';
export const HAPTIC_GAP_MS = 300;
// Affitto che si sente in mano: da questa cifra in su, pagato o incassato.
export const BIG_RENT = 200;

// Sequenze in millisecondi (vibra, pausa, vibra...): brevi, mai più di mezzo secondo in tutto.
export const HAPTIC_PATTERNS: Record<HapticEvent, number[]> = {
  yourTurn: [40, 60, 40],
  diceStop: [25],
  bigRent: [60, 40, 90],
  buy: [35],
  auctionWon: [30, 50, 70],
  gameOver: [80, 60, 80, 60, 160],
};

interface VibrateNavigator {
  vibrate?: (pattern: number | number[]) => boolean;
}

export interface HapticsDeps {
  navigator?: VibrateNavigator | null;
  now?: () => number;
  // assente: preferenza salvata, altrimenti hapticDefault(isPhoneDevice())
  enabled?: boolean;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

// Valore di serie: accese sui telefoni, spente sui computer.
export function hapticDefault(isPhone: boolean): boolean {
  return isPhone;
}

// Telefono o tablet: dito come puntatore principale e schermo piccolo.
export function isPhoneDevice(win: Pick<Window, 'matchMedia'> | null = typeof window === 'undefined' ? null : window): boolean {
  try {
    return !!win?.matchMedia?.('(pointer: coarse)').matches && !!win.matchMedia('(max-width: 1100px)').matches;
  } catch {
    return false;
  }
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class Haptics {
  private nav: VibrateNavigator | null;
  private now: () => number;
  private storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  private on: boolean;
  private last = -Infinity;
  // vibrazioni partite (per le prove e per il pannello di diagnosi)
  fired = 0;

  constructor(deps: HapticsDeps = {}) {
    this.nav = deps.navigator !== undefined ? deps.navigator : typeof navigator === 'undefined' ? null : (navigator as VibrateNavigator);
    this.now = deps.now ?? (() => (typeof performance === 'undefined' ? Date.now() : performance.now()));
    this.storage = deps.storage !== undefined ? deps.storage : defaultStorage();
    if (deps.enabled !== undefined) this.on = deps.enabled;
    else {
      let saved: string | null = null;
      try {
        saved = this.storage?.getItem(PREF_HAPTICS) ?? null;
      } catch {
        /* archiviazione non disponibile */
      }
      this.on = saved === null ? hapticDefault(isPhoneDevice()) : saved === '1';
    }
  }

  // Il dispositivo sa vibrare? (l'impostazione si mostra solo dove serve)
  get supported(): boolean {
    return typeof this.nav?.vibrate === 'function';
  }

  get enabled(): boolean {
    return this.on;
  }

  // Cambia e ricorda la scelta. Spegnendo, ferma una vibrazione in corso.
  setEnabled(on: boolean): void {
    this.on = on;
    try {
      this.storage?.setItem(PREF_HAPTICS, on ? '1' : '0');
    } catch {
      /* ignora */
    }
    if (!on && this.supported) {
      try {
        this.nav!.vibrate!(0);
      } catch {
        /* ignora */
      }
    }
  }

  // Vibra per un evento. true se il telefono ha davvero ricevuto la vibrazione.
  fire(event: HapticEvent): boolean {
    if (!this.on || !this.supported) return false;
    const t = this.now();
    if (t - this.last < HAPTIC_GAP_MS) return false;
    let ok = false;
    try {
      ok = this.nav!.vibrate!(HAPTIC_PATTERNS[event]) !== false;
    } catch {
      ok = false;
    }
    if (ok) {
      this.last = t;
      this.fired++;
    }
    return ok;
  }

  // Vibra per una battuta se riguarda chi tiene il telefono (mySeat; null = schermo condiviso:
  // solo la fine della partita).
  forBeat(beat: Beat, mySeat: number | null): HapticEvent | null {
    const e = hapticForBeat(beat, mySeat);
    return e && this.fire(e) ? e : null;
  }
}

// Evento di vibrazione di una battuta per un posto (puro: senza vibrare).
export function hapticForBeat(beat: Beat, mySeat: number | null): HapticEvent | null {
  if (beat.type === 'gameOver') return 'gameOver';
  if (mySeat === null) return null;
  const mine = beat.players[0] === mySeat;
  switch (beat.type) {
    case 'turn':
      return mine ? 'yourTurn' : null;
    case 'dice':
      return mine ? 'diceStop' : null;
    case 'buy':
      return mine ? 'buy' : null;
    case 'auctionEnd':
      return mine ? 'auctionWon' : null;
    case 'payment':
      return beat.reason === 'rent' && (beat.amount ?? 0) >= BIG_RENT && (beat.from === mySeat || beat.to === mySeat) ? 'bigRent' : null;
    default:
      return null;
  }
}

// Un solo interruttore per tutta la pagina: la partita e la finestra delle impostazioni usano lo
// stesso oggetto (il modulo si carica una volta sola con import()).
let shared: Haptics | null = null;
export function sharedHaptics(): Haptics {
  return (shared ??= new Haptics());
}
