// Account dei giocatori sullo stesso dispositivo, senza server e senza servizi esterni.
//
// Ogni account ha le sue preferenze: personaggio, impostazioni, traguardi e carriera, campagna,
// regole salvate, velocità, vista... Le cose del dispositivo (partita in corso, partite salvate,
// campionato, tabelloni disegnati, profili degli amici) restano in comune.
//
// Come funziona: l'account in uso tiene i suoi dati nelle chiavi di sempre ("sdrogopoli-profilo",
// "sdrogopoli-aspetto"...), così il resto del gioco non cambia. Gli altri account tengono i loro
// dati in un pacchetto ciascuno ("sdrogopoli-account-dati:<id>"). Cambiare account vuol dire:
//  1. mettere da parte i dati di chi esce nel suo pacchetto;
//  2. segnare nell'elenco chi entra;
//  3. rimettere nelle chiavi di sempre il pacchetto di chi entra, poi cancellare quel pacchetto.
// Se il gioco si chiude a metà, all'avvio repairAccounts() trova il pacchetto dell'account in uso
// e finisce il passo 3: nessun dato va perso e nessuno finisce nei dati di un altro.
//
// Il PIN (facoltativo, 4-8 cifre) serve a non entrare per sbaglio nell'account di un altro: è un
// lucchetto da tavolo, non una protezione vera (chi ha il dispositivo può leggere l'archivio).
// Si conserva solo la sua impronta SHA-256 con un sale casuale, mai il PIN.
//
// Puro: l'archivio arriva da fuori (StorageLike) e il file importa solo safeStore (già nel pacchetto
// iniziale). Qui c'è quello che serve all'avvio; cambiare, creare, rinominare ed eliminare sono in
// accountOps.ts e la finestra in src/ui/accountView.ts, tutti e due caricati su richiesta.
import { BACKUP_SUFFIX, PROTECTED_KEYS, type StorageLike } from './safeStore';

export const ACCOUNTS_KEY = 'sdrogopoli-account';
export const ACCOUNT_DATA_PREFIX = 'sdrogopoli-account-dati:';
export const ACCOUNTS_VERSION = 1;
export const MAX_ACCOUNTS = 12;
export const MAX_NAME = 16;
// chiave del nome di chi possiede il dispositivo (prefs.ts): segue l'account in uso
export const OWNER_KEY = 'sdrogopoli-proprietario';

// Le preferenze che appartengono a ogni account (con la loro copia precedente, se ce l'hanno).
export const ACCOUNT_KEYS: readonly string[] = 'profilo aspetto impostazioni campagna specializzazioni sfide importati regole-salvate nome-online pedina-online tipo-partita tabellone tutorial velocita vista cielo meteo compatto cornice ricompense musica musica-mia musica-link effetti vibrazioni partita-del-giorno sfida-attiva tappa-data lago-opzioni lago-ultra'
  .split(' ')
  .map((k) => 'sdrogopoli-' + k);

// tutte le chiavi da spostare: quelle protette hanno anche "<chiave>~prec"
export const MOVED_KEYS: readonly string[] = ACCOUNT_KEYS.flatMap((k) => (PROTECTED_KEYS.includes(k) ? [k, k + BACKUP_SUFFIX] : [k]));

export interface AccountPin {
  salt: string;
  hash: string;
}

export interface AccountCloud {
  code: string;
  synced: number;
  hash: string;
}

export interface AccountInfo {
  id: string;
  name: string;
  pin?: AccountPin;
  // copia in rete (src/net/cloudSave.ts): codice segreto, momento (ms) dell'ultima copia conosciuta,
  // impronta dei dati di quella copia (per sapere se sul dispositivo è cambiato qualcosa da allora)
  cloud?: AccountCloud;
  // true per il primo account creato da solo, finché nessuno gli dà un nome (o finisce una partita)
  auto?: boolean;
  // ISO: quando è stato creato e quando è stato usato l'ultima volta
  created: string;
  used: string;
}

export interface AccountRegistry {
  version: number;
  active: string;
  accounts: AccountInfo[];
}

export type AccountCode = 'ok' | 'quota' | 'unavailable' | 'unknown' | 'full' | 'nameTaken' | 'badName' | 'last' | 'future';

export interface AccountResult {
  code: AccountCode;
  registry?: AccountRegistry;
}

// Due nomi sono lo stesso account se coincidono senza maiuscole e spazi in più (come nameKey di prefs.ts).
export const sameName = (a: string, b: string): boolean => cleanName(a).toLocaleLowerCase() === cleanName(b).toLocaleLowerCase();
export const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);

export const dataKey = (id: string): string => ACCOUNT_DATA_PREFIX + id;



// ---------- lettura ----------

function parseInfo(v: unknown): AccountInfo | null {
  const o = (v ?? {}) as AccountInfo;
  return typeof o.id === 'string' && typeof o.name === 'string' && cleanName(o.name) ? o : null;
}

// L'elenco degli account, null se non c'è o è illeggibile. Una versione più nuova non si tocca.
export function loadRegistry(store: StorageLike | null | undefined): AccountRegistry | null {
  try {
    const o = JSON.parse(store?.getItem(ACCOUNTS_KEY) ?? 'null') as AccountRegistry | null;
    const accounts = (Array.isArray(o?.accounts) ? o!.accounts : []).map(parseInfo).filter((a): a is AccountInfo => !!a).slice(0, MAX_ACCOUNTS);
    if (!o || !accounts.length) return null;
    return { version: Number(o.version) || 0, active: accounts.some((a) => a.id === o.active) ? o.active : accounts[0].id, accounts };
  } catch {
    return null;
  }
}

export const activeAccount = (r: AccountRegistry): AccountInfo => r.accounts.find((a) => a.id === r.active) ?? r.accounts[0];
export const findByName = (r: AccountRegistry, name: string): AccountInfo | undefined => r.accounts.find((a) => sameName(a.name, name));

// ---------- pacchetti ----------

// Le preferenze dell'account in uso, come sono adesso nell'archivio.
export function snapshot(store: StorageLike): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of MOVED_KEYS) {
    const v = store.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

export function readBundle(store: StorageLike, id: string): Record<string, string> | null {
  try {
    const data = JSON.parse(store.getItem(dataKey(id)) ?? 'null')?.data;
    if (!data || typeof data !== 'object') return null;
    return Object.fromEntries(MOVED_KEYS.filter((k) => typeof data[k] === 'string').map((k) => [k, data[k] as string]));
  } catch {
    return null;
  }
}

export function writeBundle(store: StorageLike, id: string, data: Record<string, string>): void {
  store.setItem(dataKey(id), JSON.stringify({ version: ACCOUNTS_VERSION, data }));
}

// Rimette un pacchetto nelle chiavi di sempre. Se lo spazio finisce a metà, rimette com'era.
export function applyBundle(store: StorageLike, data: Record<string, string>): void {
  const before = snapshot(store);
  try {
    for (const k of MOVED_KEYS) {
      if (k in data) store.setItem(k, data[k]);
      else store.removeItem(k);
    }
  } catch (e) {
    for (const k of MOVED_KEYS) {
      try {
        if (k in before) store.setItem(k, before[k]);
        else store.removeItem(k);
      } catch {
        /* ignora */
      }
    }
    throw e;
  }
}






// Scrive una preferenza di un account che non è in uso (per esempio i traguardi di chi ha giocato
// sullo stesso dispositivo con il suo nome). Per l'account in uso si scrive la chiave di sempre.
export function writeAccountKey(store: StorageLike, r: AccountRegistry, id: string, key: string, value: string): AccountCode {
  if (!MOVED_KEYS.includes(key)) return 'unknown';
  try {
    if (id === r.active) {
      store.setItem(key, value);
      return 'ok';
    }
    if (!r.accounts.some((a) => a.id === id)) return 'unknown';
    const data = readBundle(store, id) ?? {};
    data[key] = value;
    writeBundle(store, id, data);
    return 'ok';
  } catch {
    return 'unavailable';
  }
}

// All'avvio: finisce un cambio di account rimasto a metà (vedi in cima). Il primo account si crea
// quando si apre la finestra degli account (ensureAccounts in accountOps.ts).
export function finishSwitch(store: StorageLike | null | undefined): void {
  const r = loadRegistry(store);
  if (!store || !r) return;
  const pending = readBundle(store, r.active);
  if (!pending) return;
  applyBundle(store, pending);
  store.removeItem(dataKey(r.active));
}
