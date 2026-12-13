// Continuità della partita online (C13). Puro: niente rete, niente orologio (l'ora arriva da fuori).
//
//  - publicSnapshot: lo stato che vede un posto. Gli obiettivi segreti degli altri, le offerte chiuse
//    degli altri, l'ordine dei mazzi e il seme dei dadi restano sull'oste: chi guarda il traffico
//    non può sapere carte future o segreti altrui. Lo stato resta valido per il motore (stesse carte,
//    solo in ordine diverso).
//  - SeqWindow: per ogni dispositivo, ultima mossa confermata e mosse già viste (doppioni scartati).
//  - versionCheck: protocollo e contenuti (mappe, campagna) devono coincidere per sedersi al tavolo.
import type { GameState } from '../engine';
import type { NetAck, NetResendRequest } from '../contracts/cycle2';
import { CONTENT_VERSION } from '../contracts/cycle2';
import type { SiteVersion, VersionVerdict } from '../contracts/cycle3';

// Dopo quanto un dispositivo che non ha confermato l'ultimo stato lo riceve di nuovo.
export const RESEND_MS = 2_500;
// Dopo quanto un ospite rimanda la sua mossa se non arriva nessuna risposta.
export const ACTION_RETRY_MS = 3_000;
// Tentativi al massimo per una stessa mossa.
export const MAX_ACTION_RETRIES = 3;

export type { NetAck, NetResendRequest };

// Valore messo al posto di un segreto altrui (nei mazzi si tiene la carta, cambia solo l'ordine).
export const HIDDEN_GOAL = 'nascosto';

// Lo stato visto da un posto (null = spettatore). Non modifica l'originale.
export function publicSnapshot(state: GameState, seat: number | null): GameState {
  const s = structuredClone(state);
  // obiettivi segreti: si vede il proprio e quelli già completati (che sono pubblici)
  if (s.secretGoals) {
    s.secretGoals = s.secretGoals.map((g, i) => (i === seat || g.doneRound !== undefined ? g : ({ id: HIDDEN_GOAL } as unknown as typeof g)));
  }
  // asta segreta: si sa chi ha già offerto, non quanto (la propria offerta si vede)
  if (s.auction?.sealedBids) {
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(s.auction.sealedBids)) out[Number(k)] = Number(k) === seat ? v : 0;
    s.auction.sealedBids = out;
  }
  // mazzi: stesse carte, in ordine alfabetico; generatore: niente seme né stato
  for (const k of Object.keys(s.decks) as (keyof GameState['decks'])[]) {
    const d = s.decks[k];
    if (Array.isArray(d)) s.decks[k] = [...d].sort() as never;
  }
  delete s.seed;
  delete s.rngState;
  return s;
}

// Vero se nello stato visto da `seat` c'è qualcosa che gli altri tengono segreto (per i test).
export function leaksSecrets(full: GameState, seen: GameState, seat: number | null): string[] {
  const out: string[] = [];
  full.secretGoals?.forEach((g, i) => {
    if (i !== seat && g.doneRound === undefined && seen.secretGoals?.[i]?.id === g.id) out.push(`secretGoals[${i}]`);
  });
  for (const [k, v] of Object.entries(full.auction?.sealedBids ?? {})) {
    if (Number(k) !== seat && v !== 0 && seen.auction?.sealedBids?.[Number(k)] === v) out.push(`sealedBids[${k}]`);
  }
  for (const k of Object.keys(full.decks) as (keyof GameState['decks'])[]) {
    const a = full.decks[k];
    const b = seen.decks[k];
    if (Array.isArray(a) && Array.isArray(b) && a.length > 1 && a.join() === b.join() && a.join() !== [...a].sort().join()) out.push(`decks.${k}`);
  }
  if (seen.seed !== undefined) out.push('seed');
  if (seen.rngState !== undefined) out.push('rngState');
  return out;
}

// Mosse viste e confermate per dispositivo.
export class SeqWindow {
  // ultima mossa (numero d'ordine dell'ospite) già applicata, per dispositivo
  private lastAction = new Map<string, number>();
  // ultimo stato confermato (n) e quando gli si è mandato l'ultimo stato
  private acked = new Map<string, number>();
  private sentAt = new Map<string, number>();

  // Una mossa con numero già visto è un doppione (rete che ripete o ospite che riprova).
  isDuplicate(peer: string, seq: number): boolean {
    return Number.isInteger(seq) && seq <= (this.lastAction.get(peer) ?? 0);
  }

  markAction(peer: string, seq: number): void {
    if (Number.isInteger(seq) && seq > (this.lastAction.get(peer) ?? 0)) this.lastAction.set(peer, seq);
  }

  // Conferma di uno stato: vale solo se va avanti (conferme vecchie o fuori ordine si ignorano).
  ack(peer: string, n: number): boolean {
    if (!Number.isInteger(n) || n <= (this.acked.get(peer) ?? -1)) return false;
    this.acked.set(peer, n);
    return true;
  }

  acknowledged(peer: string): number {
    return this.acked.get(peer) ?? -1;
  }

  sent(peer: string, at: number): void {
    this.sentAt.set(peer, at);
  }

  // Dispositivi che non hanno confermato lo stato `n` da più di RESEND_MS.
  stale(peers: Iterable<string>, n: number, now: number, wait = RESEND_MS): string[] {
    const out: string[] = [];
    for (const p of peers) if ((this.acked.get(p) ?? -1) < n && now - (this.sentAt.get(p) ?? -Infinity) >= wait) out.push(p);
    return out;
  }

  // Dispositivo uscito: si dimentica la conferma (rientrando riparte da capo) ma non le mosse viste.
  forgetAck(peer: string): void {
    this.acked.delete(peer);
    this.sentAt.delete(peer);
  }
}

export interface VersionInfo {
  // versione del protocollo (protocol.ts)
  v: number;
  // versione dei contenuti (mappe, carte, campagna): assente nelle versioni prima del ciclo 2
  content?: number;
}

// Si può giocare insieme? 'protocol' = messaggi diversi, 'content' = mappe o carte diverse.
// Una versione senza "content" (prima del ciclo 2) gioca con le regole di sempre: va bene.
export function versionCheck(host: VersionInfo, guest: VersionInfo): 'ok' | 'protocol' | 'content' {
  if (host.v !== guest.v) return 'protocol';
  if (host.content !== undefined && guest.content !== undefined && host.content !== guest.content) return 'content';
  return 'ok';
}

export const LOCAL_VERSION: VersionInfo = { v: 2, content: CONTENT_VERSION };

// Ciclo 3 (L10): chi ha il sito vecchio? Protocollo e contenuti più bassi = versione più vecchia;
// a parità, il momento della build (se tutti e due lo mandano) non impedisce di giocare.
// 'incompatible': uno è più nuovo nel protocollo e l'altro nei contenuti (non dovrebbe succedere).
export function compareVersions(host: SiteVersion, guest: SiteVersion): VersionVerdict {
  const dp = Math.sign(host.protocol - guest.protocol);
  const dc = Number.isFinite(host.content) && Number.isFinite(guest.content) ? Math.sign(host.content - guest.content) : 0;
  if (!Number.isFinite(dp)) return 'incompatible';
  if (dp === 0 && dc === 0) return 'same';
  if (dp >= 0 && dc >= 0) return 'guestOld';
  if (dp <= 0 && dc <= 0) return 'hostOld';
  return 'incompatible';
}
