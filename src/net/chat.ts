// Reazioni e frasi pronte da mandare al tavolo. Niente testo libero: niente da moderare.
import { t, type MsgKey } from '../i18n';
export interface QuickSay {
  id: string;
  text: string;
}

export const QUICK_SAYS: QuickSay[] = [
  { id: 'applausi', text: '👏' },
  { id: 'risata', text: '😂' },
  { id: 'paura', text: '😱' },
  { id: 'rabbia', text: '😤' },
  { id: 'festa', text: '🎉' },
  { id: 'ok', text: '👍' },
  { id: 'ciao', text: 'Ciao a tutti! 👋' },
  { id: 'bella', text: 'Bella mossa!' },
  { id: 'fortuna', text: 'Che fortuna!' },
  { id: 'sfortuna', text: 'Che sfortuna…' },
  { id: 'pensa', text: 'Ci sto pensando…' },
  { id: 'scambio', text: 'Facciamo uno scambio?' },
  { id: 'veloce', text: 'Dai, tocca a te!' },
  { id: 'gg', text: 'Bella partita!' },
];

// Il testo nella lingua scelta (le faccine restano uguali). null se l'id non è tra quelli previsti.
export function sayText(id: unknown): string | null {
  const q = QUICK_SAYS.find((x) => x.id === id);
  if (!q) return null;
  return /\p{L}/u.test(q.text) ? t(`say.${q.id}` as MsgKey) : q.text;
}

// al massimo un messaggio ogni tanto per posto
export const SAY_GAP_MS = 1500;

// Ciclo 3 (L10): limite per chi manda troppo. Secchiello di gettoni per chiave (posto o
// dispositivo): ne entrano `burst` di fila, poi uno ogni `everyMs`. Puro: l'ora arriva da fuori.
export class RateLimiter {
  private buckets = new Map<string | number, { tokens: number; at: number }>();

  constructor(
    readonly burst: number,
    readonly everyMs: number,
  ) {}

  // Vero se il messaggio passa (e consuma un gettone).
  allow(key: string | number, now: number): boolean {
    const b = this.buckets.get(key) ?? { tokens: this.burst, at: now };
    b.tokens = Math.min(this.burst, b.tokens + Math.max(0, now - b.at) / this.everyMs);
    b.at = now;
    this.buckets.set(key, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  // Fra quanti ms passerà il prossimo messaggio di questa chiave.
  retryIn(key: string | number, now: number): number {
    const b = this.buckets.get(key);
    if (!b) return 0;
    const tokens = Math.min(this.burst, b.tokens + Math.max(0, now - b.at) / this.everyMs);
    return tokens >= 1 ? 0 : Math.ceil((1 - tokens) * this.everyMs);
  }

  forget(key: string | number): void {
    this.buckets.delete(key);
  }
}

// Reazioni e frasi: 3 di fila, poi una ogni 4 secondi (oltre alla distanza minima SAY_GAP_MS).
export const SAY_BURST = 3;
export const SAY_EVERY_MS = 4000;
// Tutti i messaggi di un dispositivo: 40 di fila, poi 20 al secondo (mosse, conferme, richieste).
export const FLOOD_BURST = 40;
export const FLOOD_EVERY_MS = 50;
