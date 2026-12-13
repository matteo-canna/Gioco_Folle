// Salvataggi sicuri (C12): profilo, amici, partita in corso, campionato, regole salvate, campagna,
// specializzazioni e sfide. Puro: l'archivio arriva da fuori (StorageLike), così si prova con
// archivi finti che si riempiono, si rompono a metà o non esistono.
//
// Regole:
//  - si scrive solo testo JSON valido; prima di sovrascrivere si tiene la copia precedente valida
//    in "<chiave>~prec";
//  - se lo spazio finisce la copia di prima resta intatta (setItem fallisce tutto o niente) e il
//    risultato dice 'quota';
//  - dopo ogni scrittura si rilegge: se il testo non torna (scrittura incompleta) si rimette la
//    copia di prima;
//  - in lettura, se la copia principale è rotta si usa la precedente ('recovered');
//  - un dato scritto da una versione più nuova del gioco non si legge e non si sovrascrive ('future');
//  - niente viene cancellato senza lasciare la copia precedente.
// Questo file non importa altro che tipi: sta nel pacchetto iniziale (prefs.ts lo usa).
// Campagna, import ed export sono in saveBundle.ts.
import type { LoadResult, SaveCode, SaveResult } from '../contracts/cycle2';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const BACKUP_SUFFIX = '~prec';

// Chiavi nuove del ciclo 2 (prefisso storico "sdrogopoli-", vedi docs/contratti-ciclo-2.md).
export const CYCLE2_KEYS = {
  campaign: 'sdrogopoli-campagna',
  specs: 'sdrogopoli-specializzazioni',
  challenges: 'sdrogopoli-sfide',
  // impronte dei file di profilo già importati (per non sommare due volte lo stesso file)
  imported: 'sdrogopoli-importati',
} as const;

// Le chiavi che hanno copia precedente e recupero.
export const PROTECTED_KEYS: readonly string[] = [
  'sdrogopoli-profilo',
  'sdrogopoli-profili-amici',
  'sdrogopoli-partita',
  'sdrogopoli-campionato',
  'sdrogopoli-regole-salvate',
  CYCLE2_KEYS.campaign,
  CYCLE2_KEYS.specs,
  CYCLE2_KEYS.challenges,
  // ciclo 3: ripresa della partita interrotta (resume.ts)
  'sdrogopoli-ripresa',
];

export const isProtected = (key: string): boolean => PROTECTED_KEYS.includes(key);
export const backupKey = (key: string): string => key + BACKUP_SUFFIX;

// Versione dichiarata dal dato (campo "version" in cima), 0 se non c'è.
export function dataVersion(raw: unknown): number {
  const v = raw && typeof raw === 'object' ? (raw as { version?: unknown }).version : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function tryParse(text: string | null): { ok: true; value: unknown } | { ok: false } {
  if (text === null) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function isQuota(e: unknown): boolean {
  const err = e as { name?: string; code?: number } | null;
  return !!err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014);
}

export function get(store: StorageLike, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export interface WriteOptions {
  // versione massima che questa build sa leggere: se il dato già salvato è più nuovo non si tocca
  maxVersion?: number;
}

// Scrive un testo JSON in una chiave protetta (o qualunque chiave) tenendo la copia precedente.
export function safeWrite(store: StorageLike | null | undefined, key: string, value: string, opts: WriteOptions = {}): SaveResult {
  const bytes = value.length * 2;
  if (!store) return { code: 'unavailable', key, bytes: 0 };
  if (!tryParse(value).ok) return { code: 'invalid', key, bytes: 0 };
  let current: string | null;
  try {
    current = store.getItem(key);
  } catch {
    return { code: 'unavailable', key, bytes: 0 };
  }
  if (current === value) return { code: 'unchanged', key, bytes: 0 };
  const prev = tryParse(current);
  if (prev.ok && opts.maxVersion !== undefined && dataVersion(prev.value) > opts.maxVersion) return { code: 'future', key, bytes: 0 };
  // copia precedente: solo se quella di adesso è valida (una copia rotta non sostituisce una buona)
  let backedUp = false;
  if (prev.ok && current !== null) {
    try {
      store.setItem(backupKey(key), current);
      backedUp = true;
    } catch {
      /* senza spazio per la copia si prova lo stesso: setItem non lascia mai metà testo */
    }
  }
  try {
    store.setItem(key, value);
  } catch (e) {
    if (!isQuota(e)) return { code: 'unavailable', key, bytes: 0 };
    // spazio finito: la copia appena fatta è uguale alla principale (che resta intatta), quindi si
    // può togliere per fare posto e riprovare una volta
    if (!backedUp) return { code: 'quota', key, bytes: 0 };
    try {
      store.removeItem(backupKey(key));
      store.setItem(key, value);
    } catch {
      try {
        store.setItem(backupKey(key), current as string);
      } catch {
        /* la principale è comunque quella di prima */
      }
      return { code: 'quota', key, bytes: 0 };
    }
  }
  // rilettura: una scrittura incompleta non deve restare al posto della copia buona
  if (get(store, key) !== value) {
    try {
      if (prev.ok && current !== null) store.setItem(key, current);
    } catch {
      /* la copia precedente resta comunque in ~prec */
    }
    return { code: 'invalid', key, bytes: 0 };
  }
  return { code: 'ok', key, bytes };
}

export interface ReadOptions<T> {
  // trasforma il JSON letto nel dato (null = non riconosciuto)
  parse: (raw: unknown) => T | null;
  maxVersion?: number;
  // passi di migrazione: versione di partenza → dato alla versione successiva
  migrations?: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>>;
}

// Porta un dato vecchio alla versione corrente, un passo per volta. I passi mancanti si saltano.
export function migrate(raw: unknown, target: number, steps: ReadOptions<unknown>['migrations'] = {}): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  let o = raw as Record<string, unknown>;
  for (let v = dataVersion(o); v < target; v++) {
    const step = steps[v];
    o = step ? step(structuredClone(o)) : { ...o };
    o.version = v + 1;
  }
  return o;
}

// Legge una chiave: copia principale, poi copia precedente. Non scrive mai.
export function safeRead<T>(store: StorageLike | null | undefined, key: string, opts: ReadOptions<T>): LoadResult<T> {
  if (!store) return { code: 'unavailable', key, data: null, from: 'none' };
  const load = (text: string | null): { code: SaveCode; data: T | null } => {
    const p = tryParse(text);
    if (!p.ok) return { code: 'invalid', data: null };
    if (opts.maxVersion !== undefined && dataVersion(p.value) > opts.maxVersion) return { code: 'future', data: null };
    const value = opts.maxVersion !== undefined && opts.migrations ? migrate(p.value, opts.maxVersion, opts.migrations) : p.value;
    const data = opts.parse(value);
    return data === null ? { code: 'invalid', data: null } : { code: 'ok', data };
  };
  let primaryText: string | null;
  try {
    primaryText = store.getItem(key);
  } catch {
    return { code: 'unavailable', key, data: null, from: 'none' };
  }
  if (primaryText === null) return { code: 'ok', key, data: null, from: 'none' };
  const primary = load(primaryText);
  if (primary.code === 'ok') return { code: 'ok', key, data: primary.data, from: 'primary' };
  if (primary.code === 'future') return { code: 'future', key, data: null, from: 'primary' };
  const backup = load(get(store, backupKey(key)));
  if (backup.code === 'ok') return { code: 'recovered', key, data: backup.data, from: 'backup' };
  return { code: 'invalid', key, data: null, from: 'none' };
}

// Testo da usare per una chiave protetta: la principale se è JSON valido, altrimenti la precedente.
// Per prefs.readPref, che restituisce testo e non sa nulla dei formati.
export function readText(store: StorageLike, key: string): string | null {
  const primary = get(store, key);
  if (primary === null || tryParse(primary).ok) return primary;
  const backup = get(store, backupKey(key));
  return backup !== null && tryParse(backup).ok ? backup : primary;
}

// Togliere una chiave protetta lascia il suo ultimo valore valido nella copia precedente.
export function safeRemove(store: StorageLike | null | undefined, key: string): SaveCode {
  if (!store) return 'unavailable';
  let current: string | null;
  try {
    current = store.getItem(key);
  } catch {
    return 'unavailable';
  }
  if (current === null) return 'unchanged';
  try {
    if (tryParse(current).ok) store.setItem(backupKey(key), current);
  } catch {
    /* niente spazio per la copia: si toglie lo stesso, come chiesto */
  }
  try {
    store.removeItem(key);
    return 'ok';
  } catch {
    return 'unavailable';
  }
}
