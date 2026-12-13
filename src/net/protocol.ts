// Messaggi tra i dispositivi di una partita online. Chi ha creato il tavolo (l'"oste") tiene la
// partita vera: gli altri mandano solo le loro mosse e ricevono lo stato aggiornato.
import type { Action, Appearance, GameState } from '../engine';
import type { MsgKey, Params } from '../i18n';
import type { NetAck, NetResendRequest } from '../contracts/cycle2';
import type { PrivateSeatView } from '../contracts/cycle3';

// 2: registro e motivi dei rifiuti come frasi da tradurre (chiave e valori)
export const PROTOCOL_VERSION = 2;

// Tempo massimo per rispondere alla proposta di rivincita: chi non risponde passa al computer.
export const REMATCH_TIMEOUT_MS = 30_000;

// Chi siede al tavolo prima dell'inizio.
export interface Member {
  id: string;
  name: string;
  look: Appearance | null;
  ready: boolean;
  host: boolean;
}

// Da un ospite all'oste.
export type ToHost =
  // "key" resta uguale se la pagina si ricarica: serve a riprendere il proprio posto
  // content: versione di mappe e carte (dal ciclo 2; assente nelle versioni prima)
  | { t: 'hello'; v: number; name: string; look: Appearance | null; key?: string; content?: number }
  | { t: 'ready'; ready: boolean; name: string; look: Appearance | null }
  | { t: 'action'; action: Action; seq: number }
  // reazione o frase pronta (solo l'id, vedi chat.ts)
  | { t: 'say'; id: string }
  // risposta di un ospite alla proposta di rivincita a fine partita
  | { t: 'rematchReply'; accept: boolean }
  // conferma di uno stato ricevuto ("seq" = n dello stato) e richiesta di rimandarlo (continuity.ts).
  // Le versioni prima del ciclo 2 non li mandano e ignorano quelli che ricevono.
  | NetAck
  | NetResendRequest;

// Dall'oste agli ospiti.
export type ToGuest =
  // chi c'è al tavolo prima dell'inizio
  | { t: 'lobby'; members: Member[]; computers: number; you?: string; boardId?: string }
  // posto assegnato (null = si guarda soltanto)
  | { t: 'welcome'; seat: number | null; boardId?: string }
  // stato completo dopo ogni mossa; "n" conta le mosse, così si scartano messaggi vecchi
  | { t: 'state'; state: GameState; n: number; action: Action | null; boardId?: string }
  // ciclo 3: vista privata del posto (privateView.ts), solo al dispositivo seduto a quel posto,
  // subito dopo lo stato con lo stesso n. Le versioni prima la ignorano.
  | { t: 'private'; view: PrivateSeatView }
  // mossa rifiutata (non è il tuo turno, regola violata…)
  // reason è il testo in italiano; key e p la frase da mostrare nella lingua di chi la riceve
  | { t: 'rejected'; seq: number; reason: string; key?: MsgKey; p?: Params }
  // posti scollegati, posti mossi dal computer perché il tempo è scaduto, tempo per ogni mossa
  | { t: 'presence'; offline: number[]; away: number[]; limitMs: number | null }
  | { t: 'said'; seat: number; id: string }
  // proposta di rivincita a fine partita: chi ha accettato, chi ha rifiutato e chi deve ancora rispondere
  | { t: 'rematch'; accepted: number[]; declined: number[]; pending: number[]; timeoutMs: number }
  | { t: 'bye'; reason: string; key?: MsgKey; p?: Params };

export type NetMessage = ToHost | ToGuest;
