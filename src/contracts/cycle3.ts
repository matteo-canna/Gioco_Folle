// Contratti condivisi del terzo ciclo: la mossa raccontata (battute e ritmo), il motore in
// background, suoni e vibrazioni, la vista privata dei telefoni, la ripresa delle partite,
// il passaggio del profilo tra dispositivi e la rete.
//
// Solo tipi e identificatori stabili: nessuna logica, nessun DOM, nessun Three.js.
// Regola: si aggiungono campi facoltativi, non si cambiano né si tolgono quelli esistenti.
// Documentazione completa con esempi: docs/contratti-ciclo-3.md.
import type { Action, DeckId, GameState, SprintFace } from '../engine';
import type { Message } from '../i18n';
import type { ChainChoiceView, Forecast, ImportSummary, TradeAlternative } from './cycle2';

// Versione dei dati salvati dai moduli del ciclo 3 (ripresa, preferenze di vibrazione).
export const CYCLE3_DATA_VERSION = 1;

// ---------- L2: battute della mossa ----------

// Tipi stabili delle battute: l'interfaccia sceglie animazione e suono in base a questo.
export const BEAT_TYPES = [
  'dice', // lancio dei dadi (dice, sprint, double)
  'move', // spostamento della pedina casella per casella (path, passGo) o salto (jump)
  'payment', // soldi da "from" a "to" (amount, reason)
  'buy', // acquisto dalla banca (spaces[0], amount)
  'decline', // rinuncia all'acquisto: la casella va all'asta
  'auctionStart', // apertura dell'asta (spaces[0], secret)
  'bid', // offerta (amount; nelle aste segrete amount assente)
  'auctionPass', // chi esce dall'asta
  'auctionEnd', // vincitore (players[0], amount) o nessuna offerta (players vuoto)
  'build', // casa o palazzo (spaces[0], houses dopo)
  'sell', // vendita di una casa (spaces[0], houses dopo)
  'mortgage',
  'unmortgage',
  'card', // carta pescata (card) o scelta su una carta (card.option)
  'jail', // entrata in Caserma (jail: 'in') o uscita (jail: 'double' | 'fine' | 'card')
  'trade', // scambio proposto, controproposto, accettato o rifiutato (trade)
  'transfer', // una casella cambia padrone fuori da acquisto e asta (scambio, fallimento, banca)
  'project', // contributo, fase completata o dividendo di un progetto (project)
  'chain', // catena offerta, scelta o conseguenza arrivata (chain)
  'event', // evento del quartiere, Ruota del Mercato, tassa sul patrimonio, banchiere, Dado Sprint
  'loan', // prestito preso o rimborsato
  'share', // quota comprata o venduta
  'landmark', // edificio speciale costruito o venduto
  'goal', // obiettivo segreto completato
  'groupComplete', // quartiere completato (da bigMoments)
  'hotel', // palazzo costruito (da bigMoments)
  'bankrupt', // fallimento (da bigMoments)
  'turn', // tocca a un altro giocatore
  'gameOver', // fine partita (winner, winReason)
] as const;
export type BeatType = (typeof BEAT_TYPES)[number];

// Peso: quanto conta per la regia. "big" = momento importante (la telecamera si avvicina).
export type BeatWeight = 'small' | 'normal' | 'big';

// Chi paga o incassa: un posto, la banca o la Panchina del Parco.
export type Party = number | 'bank' | 'pot';

// Perché si muovono i soldi (per l'icona e la frase dell'avviso).
export type PaymentReason =
  | 'rent'
  | 'tax'
  | 'salary'
  | 'card'
  | 'jailFine'
  | 'purchase'
  | 'auction'
  | 'build'
  | 'sell'
  | 'mortgage'
  | 'unmortgage'
  | 'interest'
  | 'trade'
  | 'dividend'
  | 'project'
  | 'chain'
  | 'event'
  | 'loan'
  | 'share'
  | 'landmark'
  | 'goal'
  | 'banker'
  | 'wealthTax'
  | 'pot'
  | 'bankruptcy'
  | 'other';

// Durata consigliata in millisecondi per le tre velocità di base (lenta = normale ÷ 0,6).
export interface BeatTiming {
  normal: number;
  fast: number;
  instant: number;
}

export interface Beat {
  // stabile: "<eventCount dello stato dopo>:<numero della battuta>". Una stessa mossa, rigiocata,
  // rivista in replay o ricevuta online, dà sempre gli stessi id (serve a non ripetere le battute).
  id: string;
  type: BeatType;
  weight: BeatWeight;
  // posti coinvolti: il primo è il protagonista
  players: number[];
  // caselle coinvolte (id), nell'ordine in cui contano
  spaces: string[];
  // importo in foulbucks (sempre positivo)
  amount?: number;
  // solo "payment"
  from?: Party;
  to?: Party;
  reason?: PaymentReason;
  // solo "dice"
  dice?: [number, number];
  sprint?: SprintFace | null;
  double?: boolean;
  // solo "move": indici delle caselle attraversate, partenza esclusa, arrivo incluso
  path?: number[];
  passGo?: boolean;
  // salto senza percorso (Caserma, carta "vai a")
  jump?: boolean;
  backwards?: boolean;
  // solo "card"
  card?: { id: string; deck: DeckId | null; option?: number };
  // solo "jail"
  jail?: 'in' | 'double' | 'fine' | 'card';
  // solo "build" / "sell": case dopo la mossa (5 = palazzo)
  houses?: number;
  // solo "auctionStart"
  secret?: boolean;
  // solo "trade"
  trade?: 'proposed' | 'countered' | 'accepted' | 'rejected';
  // solo "transfer": proprietario precedente e nuovo (null = banca)
  owner?: { from: number | null; to: number | null };
  // solo "project"
  project?: { id: string; stage: number; kind: 'contribute' | 'phase' | 'dividend' };
  // solo "chain"
  chain?: { id: string; kind: 'offered' | 'chosen' | 'consequence'; option?: 'a' | 'b'; outcome?: 'paid' | 'void'; dueRound?: number };
  // solo "gameOver"
  winner?: number | null;
  winReason?: string;
  // frase del registro da cui nasce la battuta (per didascalie e lettori di schermo)
  msg?: Message;
  ms: BeatTiming;
}

// ---------- L3: ritmo ----------

// Le quattro velocità del gioco (id di SPEEDS in src/ui/prefs.ts).
export type PaceSpeed = 'lenta' | 'normale' | 'veloce' | 'istantanea';

export interface PaceOptions {
  speed: PaceSpeed;
  // movimento ridotto (motionReduced): durate più brevi, nessuna informazione persa
  reducedMotion?: boolean;
  // al tavolo ci sono solo computer (nessuna persona guarda il proprio turno)
  onlyBots?: boolean;
  // replay o rivedi: niente pause di riflessione
  replay?: boolean;
}

// Una battuta con il suo posto nel tempo.
export interface PacedBeat {
  beat: Beat;
  // inizio rispetto all'inizio della mossa, in ms
  at: number;
  // durata da animare (0 = saltata: mostrare solo lo stato finale)
  ms: number;
  skipped: boolean;
  // a velocità istantanea le battute vicine si raggruppano: stesso numero = stesso fotogramma
  group: number;
}

export interface StepPace {
  beats: PacedBeat[];
  // pausa di riflessione prima della mossa (solo computer)
  think: number;
  // durata totale (riflessione + battute)
  total: number;
  // indice in "beats" del momento importante su cui avvicinare la telecamera (null = nessuno)
  focus: number | null;
}

// Che tipo di scelta sta facendo il computer (per la pausa di riflessione).
export type DecisionKind = 'roll' | 'buy' | 'auction' | 'build' | 'trade' | 'tradeAnswer' | 'card' | 'chain' | 'project' | 'debt' | 'jail' | 'endTurn' | 'other';

// ---------- L4: motore in background ----------

export type EngineMode = 'worker' | 'direct';

// Codici con cui una richiesta al motore in background non dà un risultato.
export type EngineErrorCode = 'superseded' | 'aborted' | 'failed' | 'disposed';

// ---------- L5: suoni dell'interfaccia ----------

export const UI_CUES = [
  'tap',
  'panelOpen',
  'panelClose',
  'diceRoll',
  'diceStop',
  'step',
  'coinSmall',
  'coinMedium',
  'coinLarge',
  'cardFlip',
  'stamp',
  'gavel',
  'build',
  'jailSiren',
  'bankrupt',
  'victory',
] as const;
export type UiCue = (typeof UI_CUES)[number];

// ---------- L6: vibrazioni ----------

export const HAPTIC_EVENTS = ['yourTurn', 'diceStop', 'bigRent', 'buy', 'auctionWon', 'gameOver'] as const;
export type HapticEvent = (typeof HAPTIC_EVENTS)[number];

// ---------- L7: vista privata dei telefoni ----------

// Le informazioni che, con un telefono collegato, si vedono solo sul telefono di quel posto.
export const PRIVATE_FIELDS = ['money', 'properties', 'secretGoal', 'jailCards', 'forecast', 'chains', 'trades', 'advice'] as const;
export type PrivateField = (typeof PRIVATE_FIELDS)[number];

export interface PrivateTrade {
  // ruolo del posto nello scambio aperto
  role: 'from' | 'to';
  offer: NonNullable<GameState['trade']>;
}

export interface PrivateSeatView {
  seat: number;
  // n dello stato da cui è calcolata (stesso numero dei messaggi "state")
  n: number;
  name: string;
  money: number;
  // caselle possedute con case e ipoteca
  properties: { id: string; houses: number; mortgaged: boolean }[];
  // obiettivo segreto proprio (id) e se è già completato
  secretGoal: { id: string; done: boolean } | null;
  jailCards: string[];
  loan: number;
  forecast: Forecast | null;
  chains: ChainChoiceView[];
  trade: PrivateTrade | null;
  // proposte suggerite dal motore per lo scambio (facoltative, calcolate a parte)
  tradeIdeas: TradeAlternative[];
  // consiglio del banchiere: chiave della frase e valori (vedi src/ui/advice.ts)
  advice: Message | null;
  // offerta chiusa propria nell'asta segreta in corso
  sealedBid: number | null;
}

// ---------- L8: ripresa delle partite ----------

export const RESUME_KINDS = ['local', 'phones', 'online', 'campaign', 'training'] as const;
export type ResumeKind = (typeof RESUME_KINDS)[number];

export interface ResumeRecord {
  v: number;
  kind: ResumeKind;
  // id del tabellone (e i dati se fatto con l'editor)
  board: string;
  initial: GameState;
  actions: Action[];
  state: GameState;
  // ms dall'epoca, dato dal chiamante
  savedAt: number;
  // telefoni e online: chiave del tavolo e posti delle persone (chiave → posto)
  // moves: n dell'ultimo stato mandato dall'oste; limitMs: tempo per mossa (HostSnapshot)
  table?: { code: string; keys: [string, number][]; phoneSeats?: number[]; hostSeat?: number | null; moves?: number; limitMs?: number | null; epoch?: number };
  // dati del tabellone quando è fatto con l'editor (come SaveFile.boardData)
  boardData?: unknown;
  // campagna e allenamento
  stageId?: string;
  exerciseId?: string;
}

// Punto della mossa in cui la partita si è interrotta (per il messaggio "riprendi").
export type ResumePoint = 'roll' | 'buy' | 'auction' | 'cardChoice' | 'mortgageChoice' | 'trade' | 'chain' | 'debt' | 'endTurn' | 'gameOver';

// ---------- L9: profilo su un altro dispositivo ----------

export type TransferCode =
  | 'waiting' // in attesa dell'altro dispositivo
  | 'connected' // collegati, in attesa di conferma
  | 'preview' // anteprima pronta sul dispositivo che riceve
  | 'sent' // chi manda ha spedito i dati
  | 'applied' // chi riceve ha importato
  | 'nothingNew' // la copia c'era già: niente da aggiungere
  | 'declined' // uno dei due ha rifiutato
  | 'invalid' // dati rovinati o di un altro gioco
  | 'future' // dati di una versione più nuova del gioco
  | 'timeout' // l'altro dispositivo non risponde
  | 'versionMismatch'; // versioni del protocollo diverse

export interface TransferStatus {
  code: TransferCode;
  // solo "preview" e "applied"
  summary?: ImportSummary;
}

// ---------- L10: rete ----------

// Versione del sito confrontata con gli amici al tavolo (vedi src/net/continuity.ts).
export interface SiteVersion {
  protocol: number;
  content: number;
  // versione del pacchetto (package.json), solo per il messaggio
  app?: string;
}

export type VersionVerdict = 'same' | 'guestOld' | 'hostOld' | 'incompatible';

// Fattore comune per animazioni, battute e pause della partita.
export const GAME_PACE_SCALE = 0.725;
