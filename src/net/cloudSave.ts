// Copia in rete dell'account (scelta di Matteo, 16 dic 2026): per ritrovare account e partita in corso
// su un altro dispositivo anche quando il primo è spento, senza un server nostro.
//
// La copia sta sui relay Nostr pubblici e gratuiti, gli stessi che il gioco usa già per collegare i
// giocatori online (trystero.ts). È un evento "dati di un'applicazione" (NIP-78, kind 30078, uno solo
// per account: ogni copia nuova sostituisce la precedente) firmato con una chiave ricavata dal codice
// dell'account. Il contenuto è compresso e cifrato (AES-GCM) con un'altra chiave ricavata dallo stesso
// codice: i relay e chiunque li legga vedono solo byte senza senso. Senza codice non si trova e non si
// legge niente; con il codice (salvato dal portachiavi del telefono) si ritrova tutto.
//
// Limiti: i relay sono gratuiti e senza garanzia. La copia va su più relay e si rinnova a ogni
// cambiamento; se un relay la perde, resta sugli altri e sul dispositivo.
//
// Questo modulo si carica solo per gli account con la copia in rete (import() da accountView.ts).
import { schnorr } from '@noble/secp256k1';

export const CLOUD_KIND = 30078;
export const CLOUD_TAG = 'gioco-folle-account';
// relay pubblici molto usati che tengono gli eventi di tipo 30078
export const CLOUD_RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://relay.snort.social', 'wss://offchain.pub'];
// oltre questa misura molti relay rifiutano l'evento
export const MAX_CONTENT = 60_000;
const TIMEOUT_MS = 6000;

// ---------- codice dell'account ----------

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// 20 caratteri (100 bit) in 4 gruppi: "K7QX2-…".
export function newCloudCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(20);
  const chars = [...bytes].map((b) => ABC[b % 32]).join('');
  return chars.match(/.{5}/g)!.join('-');
}

// Il codice come lo scrive una persona: minuscole, spazi e trattini non contano; O→0 non esiste.
export function cleanCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const validCode = (text: string): boolean => new RegExp(`^[${ABC}]{20}$`).test(cleanCode(text));

const enc = new TextEncoder();
const hex = (b: Uint8Array): string => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string): Uint8Array => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));
const sha256 = async (data: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource));

export interface CloudKeys {
  secret: Uint8Array;
  pubkey: string;
  aes: CryptoKey;
}

export async function cloudKeys(code: string): Promise<CloudKeys> {
  const c = cleanCode(code);
  const secret = await sha256(enc.encode(`gioco-folle/firma/${c}`));
  const aesRaw = await sha256(enc.encode(`gioco-folle/cifra/${c}`));
  const aes = await crypto.subtle.importKey('raw', aesRaw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { secret, pubkey: hex(schnorr.getPublicKey(secret)), aes };
}

// ---------- contenuto ----------

// Quello che viaggia: preferenze dell'account (chiavi di accounts.ts), PIN e partita in corso.
export interface CloudPayload {
  v: 1;
  name: string;
  pin?: { salt: string; hash: string };
  // quando è stata fatta questa copia (ms)
  saved: number;
  data: Record<string, string>;
  // partita in corso e sua ripresa (chiavi del dispositivo), se c'erano
  game?: Record<string, string>;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const b64 = (b: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function sealPayload(p: CloudPayload, keys: CloudKeys): Promise<string> {
  const zipped = await pipe(enc.encode(JSON.stringify(p)), new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keys.aes, zipped as BufferSource));
  const all = new Uint8Array(iv.length + sealed.length);
  all.set(iv);
  all.set(sealed, iv.length);
  return b64(all);
}

export async function openPayload(content: string, keys: CloudKeys): Promise<CloudPayload | null> {
  try {
    const all = unb64(content);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, keys.aes, all.slice(12) as BufferSource);
    const p = JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(plain), new DecompressionStream('gzip'))));
    if (!p || p.v !== 1 || typeof p.name !== 'string' || !p.data || typeof p.data !== 'object') return null;
    const strings = (o: unknown): Record<string, string> =>
      Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    return { v: 1, name: p.name, ...(p.pin && typeof p.pin.salt === 'string' && typeof p.pin.hash === 'string' ? { pin: { salt: p.pin.salt, hash: p.pin.hash } } : {}), saved: Number(p.saved) || 0, data: strings(p.data), ...(p.game ? { game: strings(p.game) } : {}) };
  } catch {
    return null;
  }
}

// ---------- eventi Nostr (NIP-01) ----------

export interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

async function eventId(e: Omit<NostrEvent, 'id' | 'sig'>): Promise<string> {
  return hex(await sha256(enc.encode(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]))));
}

export async function signEvent(content: string, keys: CloudKeys, createdAt = Math.floor(Date.now() / 1000)): Promise<NostrEvent> {
  const base = { pubkey: keys.pubkey, created_at: createdAt, kind: CLOUD_KIND, tags: [['d', CLOUD_TAG]], content };
  const id = await eventId(base);
  const sig = hex(await schnorr.signAsync(unhex(id), keys.secret));
  return { ...base, id, sig };
}

export async function verifyEvent(e: NostrEvent, pubkey: string): Promise<boolean> {
  try {
    if (e.pubkey !== pubkey || e.kind !== CLOUD_KIND || !e.tags?.some((t) => t[0] === 'd' && t[1] === CLOUD_TAG)) return false;
    if ((await eventId(e)) !== e.id) return false;
    return await schnorr.verifyAsync(unhex(e.sig), unhex(e.id), unhex(pubkey));
  } catch {
    return false;
  }
}

// ---------- relay ----------

export type SocketFactory = (url: string) => WebSocket;
const defaultSocket: SocketFactory = (url) => new WebSocket(url);

// Manda l'evento a tutti i relay; risolve con quanti l'hanno accettato.
export function publish(e: NostrEvent, relays = CLOUD_RELAYS, socket = defaultSocket, timeout = TIMEOUT_MS): Promise<number> {
  return Promise.all(
    relays.map(
      (url) =>
        new Promise<boolean>((done) => {
          let ws: WebSocket;
          const end = (ok: boolean) => {
            clearTimeout(timer);
            try {
              ws.close();
            } catch {
              /* ignora */
            }
            done(ok);
          };
          const timer = setTimeout(() => end(false), timeout);
          try {
            ws = socket(url);
          } catch {
            return end(false);
          }
          ws.onopen = () => ws.send(JSON.stringify(['EVENT', e]));
          ws.onmessage = (m) => {
            try {
              const msg = JSON.parse(String(m.data));
              if (msg[0] === 'OK' && msg[1] === e.id) end(msg[2] === true);
            } catch {
              /* messaggio strano: si aspetta */
            }
          };
          ws.onerror = () => end(false);
        }),
    ),
  ).then((r) => r.filter(Boolean).length);
}

// La copia più recente di questo account, cercata su tutti i relay; null se non c'è.
export function fetchLatest(pubkey: string, relays = CLOUD_RELAYS, socket = defaultSocket, timeout = TIMEOUT_MS): Promise<NostrEvent | null> {
  const sub = 'gf' + Math.random().toString(36).slice(2, 10);
  return Promise.all(
    relays.map(
      (url) =>
        new Promise<NostrEvent[]>((done) => {
          const found: NostrEvent[] = [];
          let ws: WebSocket;
          const end = () => {
            clearTimeout(timer);
            try {
              ws.send(JSON.stringify(['CLOSE', sub]));
              ws.close();
            } catch {
              /* ignora */
            }
            done(found);
          };
          const timer = setTimeout(end, timeout);
          try {
            ws = socket(url);
          } catch {
            return end();
          }
          ws.onopen = () => ws.send(JSON.stringify(['REQ', sub, { kinds: [CLOUD_KIND], authors: [pubkey], '#d': [CLOUD_TAG], limit: 1 }]));
          ws.onmessage = (m) => {
            try {
              const msg = JSON.parse(String(m.data));
              if (msg[0] === 'EVENT' && msg[1] === sub && msg[2]) found.push(msg[2]);
              else if (msg[0] === 'EOSE' && msg[1] === sub) end();
            } catch {
              /* ignora */
            }
          };
          ws.onerror = () => end();
        }),
    ),
  ).then(async (lists) => {
    const all = lists.flat().sort((a, b) => b.created_at - a.created_at);
    for (const e of all) if (await verifyEvent(e, pubkey)) return e;
    return null;
  });
}

// ---------- insieme ----------

export async function uploadPayload(code: string, p: CloudPayload, relays = CLOUD_RELAYS, socket = defaultSocket): Promise<{ accepted: number; createdAt: number; tooBig: boolean }> {
  const keys = await cloudKeys(code);
  let content = await sealPayload(p, keys);
  let tooBig = false;
  // troppo grande (partita lunghissima): si manda senza la partita in corso
  if (content.length > MAX_CONTENT && p.game) {
    tooBig = true;
    content = await sealPayload({ ...p, game: undefined }, keys);
  }
  // il secondo di creazione non deve tornare indietro (i relay tengono il più recente)
  const createdAt = Math.max(Math.floor(p.saved / 1000), 1);
  const e = await signEvent(content, keys, createdAt);
  return { accepted: await publish(e, relays, socket), createdAt, tooBig };
}

export async function downloadPayload(code: string, relays = CLOUD_RELAYS, socket = defaultSocket): Promise<CloudPayload | null> {
  const keys = await cloudKeys(code);
  const e = await fetchLatest(keys.pubkey, relays, socket);
  return e ? openPayload(e.content, keys) : null;
}
