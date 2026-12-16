// Operazioni sugli account (vedi accounts.ts): cambiare, creare, rinominare, eliminare, PIN.
// Caricato su richiesta con la finestra degli account (src/ui/accountView.ts).
import {
  applyBundle,
  cleanName,
  dataKey,
  loadRegistry,
  MAX_ACCOUNTS,
  MOVED_KEYS,
  OWNER_KEY,
  readBundle,
  sameName,
  snapshot,
  writeBundle,
  activeAccount,
  ACCOUNTS_KEY,
  ACCOUNTS_VERSION,
  type AccountCloud,
  type AccountCode,
  type AccountInfo,
  type AccountPin,
  type AccountRegistry,
  type AccountResult,
} from './accounts';
import { tryParse, type StorageLike } from './safeStore';

export function newAccountId(random: () => number = defaultRandom): string {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 12; i++) s += abc[Math.floor(random() * abc.length)];
  return s;
}

function defaultRandom(): number {
  return typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 : Math.random();
}

export function writeRegistry(store: StorageLike, r: AccountRegistry): void {
  store.setItem(ACCOUNTS_KEY, JSON.stringify({ version: ACCOUNTS_VERSION, active: r.active, accounts: r.accounts }));
}

export const codeOf = (e: unknown): AccountCode => (/quota/i.test(String((e as { name?: unknown })?.name ?? '')) ? 'quota' : 'unavailable');

// Il nome del proprietario (prefs.ts) segue l'account in uso; un account senza nome non ne ha.
export function syncOwner(store: StorageLike, a: AccountInfo): void {
  if (a.auto) store.removeItem(OWNER_KEY);
  else if (store.getItem(OWNER_KEY) !== a.name) store.setItem(OWNER_KEY, a.name);
}

// I dati di un account (anche di quello in uso), per mostrarli o passarli a un altro dispositivo.
export function accountData(store: StorageLike, r: AccountRegistry, id: string): Record<string, string> {
  return id === r.active ? snapshot(store) : (readBundle(store, id) ?? {});
}

// Crea l'elenco al primo uso, con i dati che ci sono già (nessuno perde niente). Il primo account
// prende il nome scritto alla prima partita finita, se c'è.
export function ensureAccounts(store: StorageLike, now = new Date(), makeId: () => string = () => newAccountId()): AccountResult {
  try {
    const raw = tryParse(store.getItem(ACCOUNTS_KEY));
    if (raw.ok && raw.value && typeof raw.value === 'object' && ((raw.value as { version?: unknown }).version as number) > ACCOUNTS_VERSION) return { code: 'future' };
    let r = loadRegistry(store);
    const owner = cleanName(store.getItem(OWNER_KEY) ?? '');
    if (!r) {
      const iso = now.toISOString();
      r = { version: ACCOUNTS_VERSION, active: makeId(), accounts: [] };
      r.accounts.push({ id: r.active, name: owner || 'Giocatore', ...(owner ? {} : { auto: true as const }), created: iso, used: iso });
      writeRegistry(store, r);
      return { code: 'ok', registry: r };
    }
    r = adoptOwner(store, r);
    return { code: 'ok', registry: r };
  } catch (e) {
    return { code: codeOf(e) };
  }
}

// L'account senza nome in uso prende il nome del proprietario (scritto alla prima partita finita).
function adoptOwner(store: StorageLike, r: AccountRegistry): AccountRegistry {
  const a = activeAccount(r);
  const owner = cleanName(store.getItem(OWNER_KEY) ?? '');
  if (!a.auto || !owner || r.accounts.some((x) => x.id !== a.id && sameName(x.name, owner))) return r;
  const next = { ...r, accounts: r.accounts.map((x) => (x.id === a.id ? { ...x, name: owner, auto: undefined } : x)) };
  writeRegistry(store, next);
  return next;
}

// ---------- cambiare, creare, rinominare, eliminare ----------

export function switchAccount(store: StorageLike, id: string, now = new Date()): AccountResult {
  const r0 = loadRegistry(store);
  if (!r0) return { code: 'unavailable' };
  let r: AccountRegistry;
  try {
    // chi esce senza nome si porta via quello del proprietario, che sta per cambiare
    r = adoptOwner(store, r0);
  } catch (e) {
    return { code: codeOf(e) };
  }
  const target = r.accounts.find((a) => a.id === id);
  if (!target) return { code: 'unknown' };
  if (id === r.active) return { code: 'ok', registry: r };
  const leaving = r.active;
  try {
    // 1. i dati di chi esce nel suo pacchetto (se non c'è spazio non cambia niente)
    writeBundle(store, leaving, snapshot(store));
  } catch (e) {
    return { code: codeOf(e) };
  }
  const next: AccountRegistry = { ...r, active: id, accounts: r.accounts.map((a) => (a.id === id ? { ...a, used: now.toISOString() } : a)) };
  try {
    // 2. chi entra
    writeRegistry(store, next);
  } catch (e) {
    try {
      store.removeItem(dataKey(leaving));
    } catch {
      /* ignora */
    }
    return { code: codeOf(e) };
  }
  try {
    // 3. i dati di chi entra al loro posto (un account nuovo non ha pacchetto: parte da zero)
    applyBundle(store, readBundle(store, id) ?? {});
    store.removeItem(dataKey(id));
    syncOwner(store, target);
  } catch (e) {
    // si torna a chi c'era: i suoi dati sono ancora nelle chiavi di sempre
    try {
      writeRegistry(store, r);
      store.removeItem(dataKey(leaving));
    } catch {
      /* repairAccounts sistemerà al prossimo avvio */
    }
    return { code: codeOf(e) };
  }
  return { code: 'ok', registry: next };
}

function checkName(r: AccountRegistry, name: string, except?: string): AccountCode | null {
  const n = cleanName(name);
  if (!n) return 'badName';
  if (r.accounts.some((a) => a.id !== except && sameName(a.name, n))) return 'nameTaken';
  return null;
}

// Crea un account e lo mette in uso (parte con le preferenze predefinite). "seed" sono preferenze
// iniziali, per esempio i traguardi che l'amico con lo stesso nome aveva già sul dispositivo.
export function createAccount(store: StorageLike, name: string, opts: { pin?: AccountPin; cloud?: AccountCloud; seed?: Record<string, string>; now?: Date; id?: string } = {}): AccountResult {
  const r = loadRegistry(store);
  if (!r) return { code: 'unavailable' };
  if (r.accounts.length >= MAX_ACCOUNTS) return { code: 'full' };
  const bad = checkName(r, name);
  if (bad) return { code: bad };
  const iso = (opts.now ?? new Date()).toISOString();
  const id = opts.id ?? newAccountId();
  const info: AccountInfo = { id, name: cleanName(name), ...(opts.pin ? { pin: opts.pin } : {}), ...(opts.cloud ? { cloud: opts.cloud } : {}), created: iso, used: iso };
  try {
    if (opts.seed && Object.keys(opts.seed).length) writeBundle(store, id, Object.fromEntries(Object.entries(opts.seed).filter(([k]) => MOVED_KEYS.includes(k))));
    writeRegistry(store, { ...r, accounts: [...r.accounts, info] });
  } catch (e) {
    try {
      store.removeItem(dataKey(id));
    } catch {
      /* ignora */
    }
    return { code: codeOf(e) };
  }
  const res = switchAccount(store, id, opts.now);
  if (res.code !== 'ok') {
    // non si è potuto entrare: l'account nuovo non resta a metà
    try {
      writeRegistry(store, r);
      store.removeItem(dataKey(id));
    } catch {
      /* ignora */
    }
  }
  return res;
}

export function renameAccount(store: StorageLike, id: string, name: string): AccountResult {
  const r = loadRegistry(store);
  if (!r) return { code: 'unavailable' };
  if (!r.accounts.some((a) => a.id === id)) return { code: 'unknown' };
  const bad = checkName(r, name, id);
  if (bad) return { code: bad };
  const next = { ...r, accounts: r.accounts.map((a) => (a.id === id ? { ...a, name: cleanName(name), auto: undefined } : a)) };
  try {
    writeRegistry(store, next);
    if (id === r.active) store.setItem(OWNER_KEY, cleanName(name));
  } catch (e) {
    return { code: codeOf(e) };
  }
  return { code: 'ok', registry: next };
}

export function setAccountPin(store: StorageLike, id: string, pin: AccountPin | null): AccountResult {
  const r = loadRegistry(store);
  if (!r) return { code: 'unavailable' };
  if (!r.accounts.some((a) => a.id === id)) return { code: 'unknown' };
  const next = {
    ...r,
    accounts: r.accounts.map((a) => {
      if (a.id !== id) return a;
      const { pin: _old, ...rest } = a;
      return pin ? { ...rest, pin } : rest;
    }),
  };
  try {
    writeRegistry(store, next);
  } catch (e) {
    return { code: codeOf(e) };
  }
  return { code: 'ok', registry: next };
}

// Elimina un account con tutte le sue preferenze. Se è quello in uso si passa prima a "nextId".
export function removeAccount(store: StorageLike, id: string, nextId?: string, now = new Date()): AccountResult {
  let r = loadRegistry(store);
  if (!r) return { code: 'unavailable' };
  if (!r.accounts.some((a) => a.id === id)) return { code: 'unknown' };
  if (r.accounts.length < 2) return { code: 'last' };
  if (id === r.active) {
    const to = nextId && nextId !== id ? nextId : r.accounts.find((a) => a.id !== id)!.id;
    const sw = switchAccount(store, to, now);
    if (sw.code !== 'ok' || !sw.registry) return sw;
    r = sw.registry;
  }
  const next = { ...r, accounts: r.accounts.filter((a) => a.id !== id) };
  try {
    writeRegistry(store, next);
    store.removeItem(dataKey(id));
  } catch (e) {
    return { code: codeOf(e) };
  }
  return { code: 'ok', registry: next };
}

// ---------- PIN ----------

export const validPin = (pin: string): boolean => /^\d{4,8}$/.test(pin);

function hex(bytes: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function digest(salt: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`gioco-folle:${salt}:${pin}`);
  return hex(await crypto.subtle.digest('SHA-256', data));
}

export async function makePin(pin: string): Promise<AccountPin> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await digest(salt, pin) };
}

export async function checkPin(info: AccountInfo, pin: string): Promise<boolean> {
  if (!info.pin) return true;
  return (await digest(info.pin.salt, pin)) === info.pin.hash;
}

// ---------- copia in rete ----------

// Accende, aggiorna o spegne (null) la copia in rete di un account.
export function setAccountCloud(store: StorageLike, id: string, cloud: AccountCloud | null): AccountResult {
  const r = loadRegistry(store);
  if (!r) return { code: 'unavailable' };
  if (!r.accounts.some((a) => a.id === id)) return { code: 'unknown' };
  const next = { ...r, accounts: r.accounts.map((a) => (a.id === id ? { ...a, cloud: cloud ?? undefined } : a)) };
  try {
    writeRegistry(store, next);
  } catch (e) {
    return { code: codeOf(e) };
  }
  return { code: 'ok', registry: next };
}
