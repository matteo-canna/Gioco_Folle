// Messaggi tra i dispositivi di una partita online. Chi ha creato il tavolo (l'"oste") tiene la
// partita vera: gli altri mandano solo le loro mosse e ricevono lo stato aggiornato.
import type { Action, Appearance, BoardData, GameState } from '../engine';
import type { MsgKey, Params } from '../i18n';
import type { NetAck, NetResendRequest } from '../contracts/cycle2';
import type { PrivateSeatView, VersionVerdict } from '../contracts/cycle3';
import type { SeatSecret } from './failover';

// 2: registro e motivi dei rifiuti come frasi da tradurre (chiave e valori)
export const PROTOCOL_VERSION = 2;

// posti al tavolo online
export const MAX_SEATS = 8;

// Tempo massimo per rispondere alla proposta di rivincita: chi non risponde passa al computer.
export const REMATCH_TIMEOUT_MS = 30_000;

// Chi siede al tavolo prima dell'inizio.
export interface Member {
  id: string;
  name: string;
  look: Appearance | null;
  ready: boolean;
  host: boolean;
  // nome e personaggio scelti da chi ha creato il tavolo: l'ospite non li cambia più
  byHost?: boolean;
}

// Da un ospite all'oste.
export type ToHost =
  // "key" resta uguale se la pagina si ricarica: serve a riprendere il proprio posto
  // content: versione di mappe e carte (dal ciclo 2; assente nelle versioni prima)
  // build: momento della build del sito (ciclo 3), per dire chi ha la versione vecchia
  // seat e mySecret (ciclo 5, B1): usati solo quando si rientra da un nuovo oste dopo un cambio d'oste
  | { t: 'hello'; v: number; name: string; look: Appearance | null; key?: string; content?: number; build?: string; seat?: number; mySecret?: SeatSecret }
  | { t: 'ready'; ready: boolean; name: string; look: Appearance | null }
  | { t: 'action'; action: Action; seq: number }
  // reazione o frase pronta (solo l'id, vedi chat.ts)
  | { t: 'say'; id: string }
  // risposta di un ospite alla proposta di rivincita a fine partita
  | { t: 'rematchReply'; accept: boolean }
  // conferma di uno stato ricevuto ("seq" = n dello stato) e richiesta di rimandarlo (continuity.ts).
  // Le versioni prima del ciclo 2 non li mandano e ignorano quelli che ricevono.
  | NetAck
  | NetResendRequest
  // ciclo 5 (B1): candidatura per prendere la guida del tavolo quando l'oste non torna
  | { t: 'claimHost'; epoch: number; seat: number; moves: number }
  // risposta a una candidatura da chi è ancora collegato all'oste (o dall'oste): l'elezione si annulla
  | { t: 'hostAlive'; epoch: number };

// Dall'oste agli ospiti.
export type ToGuest =
  // chi c'è al tavolo prima dell'inizio
  // board: solo se il tabellone di chi ospita non è uno di quelli del gioco (editor, nomi e cifre propri)
  | { t: 'lobby'; members: Member[]; computers: number; you?: string; boardId?: string; board?: BoardData }
  // posto assegnato (null = si guarda soltanto)
  | { t: 'welcome'; seat: number | null; boardId?: string; board?: BoardData; epoch?: number }
  // stato completo dopo ogni mossa; "n" conta le mosse, così si scartano messaggi vecchi
  // priv (ciclo 3): vista privata del posto (privateView.ts), solo nello stato mandato al
  // dispositivo seduto a quel posto; viaggia con lo stato, così si perde o arriva insieme a lui.
  // Le versioni prima la ignorano.
  | { t: 'state'; state: GameState; n: number; action: Action | null; boardId?: string; priv?: PrivateSeatView; epoch?: number }
  // ciclo 3: vista privata aggiornata senza uno stato nuovo (dati in più arrivati dopo, per
  // esempio la previsione calcolata in background): HostRoom.refreshPrivate
  | { t: 'private'; view: PrivateSeatView }
  // mossa rifiutata (non è il tuo turno, regola violata…)
  // reason è il testo in italiano; key e p la frase da mostrare nella lingua di chi la riceve
  | { t: 'rejected'; seq: number; reason: string; key?: MsgKey; p?: Params }
  // posti scollegati, posti mossi dal computer perché il tempo è scaduto, tempo per ogni mossa
  // shared: partita sullo stesso schermo coi telefoni del QR (la guida resta sempre allo schermo)
  | { t: 'presence'; offline: number[]; away: number[]; limitMs: number | null; epoch?: number; hostSeat?: number; shared?: boolean }
  | { t: 'said'; seat: number; id: string }
  // proposta di rivincita a fine partita: chi ha accettato, chi ha rifiutato e chi deve ancora rispondere
  | { t: 'rematch'; accepted: number[]; declined: number[]; pending: number[]; timeoutMs: number }
  // ciclo 3: troppi messaggi (reazioni o frasi): riprovare fra retryMs
  | { t: 'slowDown'; retryMs: number }
  // verdict (ciclo 3): con versioni diverse, chi ha il sito vecchio (compareVersions)
  | { t: 'bye'; reason: string; key?: MsgKey; p?: Params; verdict?: VersionVerdict };

export type NetMessage = ToHost | ToGuest;
