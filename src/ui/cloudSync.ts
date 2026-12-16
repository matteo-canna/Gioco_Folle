// Copia in rete dell'account in uso (src/net/cloudSave.ts), automatica:
//  - all'avvio si cerca la copia più recente: se è stata fatta da un altro dispositivo dopo l'ultima
//    che questo conosce, preferenze e partita in corso arrivano qui e la pagina si ricarica;
//  - mentre si gioca, ogni 30 secondi (e subito quando il gioco va in secondo piano o il telefono si
//    spegne) si manda una copia nuova se qualcosa è cambiato.
// Caricato su richiesta (accountView.ts) solo per gli account con la copia in rete.
import { activeAccount, loadRegistry, MOVED_KEYS, snapshot, type AccountInfo } from '../progression/accounts';
import { setAccountCloud } from '../progression/accountOps';
import { BACKUP_SUFFIX } from '../progression/safeStore';
import { downloadPayload, uploadPayload, type CloudPayload } from '../net/cloudSave';
import { KEYS } from './prefs';
import { saveSlot } from './slots';
import type { SaveFile } from '../engine';

// La partita in corso e la sua ripresa: sono del dispositivo, ma viaggiano con chi sta giocando.
export const GAME_KEYS = [KEYS.save, 'sdrogopoli-ripresa'];
export const PULLED_FLAG = 'sdrogopoli-account-arrivato';
const EVERY_MS = 30_000;

function store(): Storage {
  return window.localStorage;
}

// Preferenze (senza le copie precedenti) e partita dell'account in uso.
export function currentPayload(s: Storage, a: AccountInfo, now = Date.now()): CloudPayload {
  const data = Object.fromEntries(Object.entries(snapshot(s)).filter(([k]) => !k.endsWith(BACKUP_SUFFIX)));
  const game: Record<string, string> = {};
  for (const k of GAME_KEYS) {
    const v = s.getItem(k);
    if (v !== null) game[k] = v;
  }
  return { v: 1, name: a.name, ...(a.pin ? { pin: a.pin } : {}), saved: now, data, ...(Object.keys(game).length ? { game } : {}) };
}

// Impronta dei dati (senza l'ora della copia): uguale = niente da mandare.
export function payloadHash(p: Pick<CloudPayload, 'data' | 'game' | 'name'>): string {
  const text = JSON.stringify([p.name, Object.entries(p.data).sort(), Object.entries(p.game ?? {}).sort()]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36) + ':' + text.length.toString(36);
}

// Mette nel dispositivo una copia arrivata dalla rete. La partita che c'era qui, se diversa, si
// conserva tra le partite salvate. Restituisce false se non si è potuto (spazio finito).
export function applyPayload(s: Storage, p: CloudPayload, keepOld: (file: SaveFile) => boolean = (f) => saveSlot('', f).ok): boolean {
  try {
    for (const k of MOVED_KEYS) {
      if (k.endsWith(BACKUP_SUFFIX)) continue;
      if (k in p.data) s.setItem(k, p.data[k]);
      else s.removeItem(k);
    }
    const mine = s.getItem(KEYS.save);
    const theirs = p.game?.[KEYS.save];
    if (theirs && theirs !== mine) {
      if (mine) {
        try {
          if (!keepOld(JSON.parse(mine) as SaveFile)) return true;
        } catch {
          /* partita rovinata: si sostituisce */
        }
      }
      for (const k of GAME_KEYS) {
        const v = p.game?.[k];
        if (v !== undefined) s.setItem(k, v);
        else s.removeItem(k);
      }
    }
    return true;
  } catch {
    return false;
  }
}

let running = false;
let lastSent = 0;
let sending = false;

async function send(force = false): Promise<void> {
  if (sending) return;
  const s = store();
  const r = loadRegistry(s);
  const a = r ? activeAccount(r) : null;
  if (!a?.cloud) return;
  const p = currentPayload(s, a);
  const hash = payloadHash(p);
  if (hash === a.cloud.hash) return;
  if (!force && Date.now() - lastSent < EVERY_MS) return;
  sending = true;
  lastSent = Date.now();
  try {
    const res = await uploadPayload(a.cloud.code, p);
    if (res.accepted > 0) {
      // l'account in uso potrebbe essere cambiato nel frattempo: si aggiorna solo se è lo stesso
      const now = loadRegistry(s);
      const same = now?.accounts.find((x) => x.id === a.id);
      if (same?.cloud?.code === a.cloud.code) setAccountCloud(s, a.id, { code: a.cloud.code, synced: p.saved, hash });
    }
  } catch {
    /* senza rete: si riprova più tardi */
  } finally {
    sending = false;
  }
}

// Cerca in rete una copia più recente dell'account in uso. true se è arrivata (la pagina va ricaricata).
// canApply: false se nel frattempo è cominciata una partita (non si cambia niente sotto le mani).
export async function pull(canApply: () => boolean = () => true): Promise<boolean> {
  const s = store();
  const r = loadRegistry(s);
  const a = r ? activeAccount(r) : null;
  if (!a?.cloud) return false;
  const p = await downloadPayload(a.cloud.code).catch(() => null);
  if (!p || p.saved <= a.cloud.synced) return false;
  // il dispositivo potrebbe aver cambiato account mentre si aspettava la rete
  if (loadRegistry(s)?.active !== a.id || !canApply()) return false;
  if (!applyPayload(s, p)) return false;
  setAccountCloud(s, a.id, { code: a.cloud.code, synced: p.saved, hash: payloadHash(p) });
  return true;
}

// All'avvio, per l'account in uso con la copia in rete.
export function startCloudSync(): void {
  if (running) return;
  running = true;
  // solo finché si è nella schermata iniziale
  void pull(() => !!document.querySelector('main.setup')).then((arrived) => {
    if (arrived) {
      try {
        sessionStorage.setItem(PULLED_FLAG, '1');
      } catch {
        /* ignora */
      }
      location.reload();
      return;
    }
    setInterval(() => void send(), EVERY_MS / 3);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void send(true);
    });
    window.addEventListener('pagehide', () => void send(true));
    void send(true);
  });
}

// Subito, dopo aver acceso la copia in rete.
export const sendNow = (): Promise<void> => send(true);
