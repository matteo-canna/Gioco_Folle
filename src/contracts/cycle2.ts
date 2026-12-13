// Contratti condivisi del secondo ciclo (campagna, progetti, previsione, trattative, carriera,
// allenamento, sfide, replay, salvataggi, rete e audio).
//
// Solo tipi e identificatori stabili: nessuna logica, nessun DOM, nessun Three.js. I moduli che
// implementano queste firme importano i tipi da qui, e così fa l'interfaccia (Codex).
// Regola: si aggiungono campi facoltativi, non si cambiano né si tolgono quelli esistenti.
// Documentazione completa con esempi: docs/contratti-ciclo-2.md.
import type { Action, BotProfile, GameRules, TradeSide } from '../engine';

// ---------- versioni ----------

// Versione dei dati salvati dai moduli nuovi (campagna, specializzazioni, sfide, allenamento).
export const CYCLE2_DATA_VERSION = 1;
// Versione dei contenuti (tappe, progetti, catene, esercizi, sfide): cambia quando cambiano i
// dati, così una sfida o una tappa con lo stesso id e la stessa versione è sempre identica.
export const CONTENT_VERSION = 1;

// Le tre città ufficiali: sono anche gli id dei tabelloni.
export const CITY_IDS = ['lago', 'alpi', 'venti'] as const;
export type CityId = (typeof CITY_IDS)[number];

// ---------- C2: campagna ----------

// Id di una tappa: "<città>-<n>" o "<città>-<n><ramo>" (es. "lago-1", "lago-3a", "alpi-5").
export type StageId = string;

// Cosa insegna una tappa (per il testo della scheda).
export type StageLesson = 'liquidita' | 'rendite' | 'pianificazione' | 'riserve' | 'aste' | 'scambi';

// Un obiettivo di tappa, misurato sul giocatore umano (posto 0).
//  when "any": basta raggiungerlo una volta durante la partita; "end": deve valere alla fine.
export type StageGoal =
  | { kind: 'worth'; min: number; when: 'any' | 'end' }
  | { kind: 'cash'; min: number; when: 'any' | 'end' }
  | { kind: 'minCash'; min: number } // contanti mai sotto "min" dopo le proprie mosse
  | { kind: 'rentReceived'; min: number }
  | { kind: 'groups'; count: number; when: 'any' | 'end' }
  | { kind: 'houses'; min: number; when: 'any' | 'end' } // case sul tabellone (palazzo = 5)
  | { kind: 'built'; min: number } // case costruite in totale (statistica)
  | { kind: 'auctionsWon'; min: number }
  | { kind: 'trades'; min: number }
  | { kind: 'noMortgage' } // nessuna ipoteca accesa alla fine
  | { kind: 'survive' } // non fallire entro il limite di giri
  | { kind: 'win' } // vincere la partita (anche al limite di giri, col patrimonio più alto)
  | { kind: 'project'; projectId: string; stage: 1 | 2 | 3 } // fase di un progetto completata
  | { kind: 'chains'; min: number }; // conseguenze di catene arrivate a scadenza

// Situazione di partenza dichiarata con gli id reali delle caselle.
export interface StageSetup {
  // soldi per posto (assente = quelli del tabellone); posto 0 = umano
  money?: number[];
  // caselle già possedute: id → [posto, case]
  owned?: Record<string, [number, number]>;
  // posizione iniziale per posto (indice della casella)
  positions?: number[];
  // regole aggiuntive della tappa (oltre a maxRounds, che viene da StageDef)
  rules?: Partial<GameRules>;
  // seme della partita (le tappe sono sempre uguali)
  seed: number;
}

export interface StageDef {
  id: StageId;
  chapter: CityId;
  boardId: CityId;
  // posizione nel capitolo (1-5; le due tappe del ramo hanno lo stesso numero)
  order: number;
  lesson: StageLesson;
  main: StageGoal;
  optional: [StageGoal, StageGoal];
  // limite di giri (diventa rules.maxRounds)
  maxRounds: number;
  setup: StageSetup;
  // avversari (posti 1..n), sempre computer
  opponents: BotProfile[];
  // tappe che si sbloccano completando l'obiettivo principale
  next: StageId[];
  // basta averne completata una (vuoto = disponibile dall'inizio)
  requires: StageId[];
  // ultima tappa del capitolo
  finale?: boolean;
  // ramo alternativo: le tappe con lo stesso "branch" sono due strade per la stessa tappa
  branch?: string;
}

// Medaglia: bronzo = obiettivo principale, argento = più un facoltativo, oro = tutti.
export type Medal = 'none' | 'bronzo' | 'argento' | 'oro';

export interface StageRecord {
  // miglior medaglia ottenuta
  best: Medal;
  // facoltativi mai completati almeno una volta (indici 0 e 1)
  optional: [boolean, boolean];
  attempts: number;
  // chiavi delle partite già registrate (niente doppio conteggio)
  games: string[];
  // giri della miglior vittoria
  bestRounds?: number;
}

export interface CampaignProgress {
  version: number;
  contentVersion: number;
  stages: Record<StageId, StageRecord>;
  // tappa in corso (per riprendere la campagna) e il suo salvataggio, se c'è
  current?: { stageId: StageId; save?: unknown };
}

export type StageState = 'locked' | 'available' | 'completed';

export interface StageView {
  id: StageId;
  state: StageState;
  medal: Medal;
  optional: [boolean, boolean];
  // tappe che la sbloccano (per il testo "completa prima…")
  requires: StageId[];
}

// Esito di una tappa a partita finita (o in corso).
export interface StageOutcome {
  stageId: StageId;
  main: boolean;
  optional: [boolean, boolean];
  medal: Medal;
  // valore corrente di ogni obiettivo, nello stesso ordine (principale, facoltativo 1, 2)
  values: [number, number, number];
  targets: [number, number, number];
  finished: boolean;
  rounds: number;
}

// ---------- C3: progetti cittadini ----------

export type ProjectBenefit =
  // a ogni nuovo giro la banca divide "amount" tra chi ha contribuito, in proporzione
  | { kind: 'dividend'; amount: number }
  // affitti del quartiere +percent% (solo con la regola dei progetti)
  | { kind: 'rentBonus'; group: string; percent: number };

export interface ProjectPhaseDef {
  // soldi da raccogliere in questa fase
  target: number;
  benefit: ProjectBenefit;
}

export interface ProjectDef {
  id: string;
  boardId: CityId;
  // tre fasi, in ordine
  phases: [ProjectPhaseDef, ProjectPhaseDef, ProjectPhaseDef];
  // contributo minimo e massimo per turno di un giocatore
  minContribution: number;
  maxPerTurn: number;
  // per contribuire serve almeno una via di questo quartiere (assente = chiunque)
  requiresGroup?: string;
}

// Stato di un progetto dentro GameState.projects (si salva con la partita).
export interface ProjectState {
  id: string;
  boardId: string;
  // fasi completate (0-3)
  stage: number;
  // soldi raccolti nella fase in corso
  progress: number;
  // obiettivo della fase in corso (0 se completato)
  target: number;
  // contributi totali per posto (id giocatore → foulbucks)
  contributors: Record<number, number>;
  completed: boolean;
  // contributo già dato nel turno in corso da chi è di turno (si azzera al cambio turno)
  turnSpent?: number;
  // giro e posto in cui si è aperta la fase in corso (assente = inizio partita: giro 1, posto 0)
  opened?: [number, number];
  // versato da ciascuno nella fase in corso (per la parte equa del primo giro di una fase)
  stageSpent?: Record<number, number>;
}

// ---------- C4: catene di conseguenze ----------

export type ChainTrigger =
  // carta delle mappe di #96 pescata da chiunque (la scelta va a chi la pesca)
  | { kind: 'card'; cardId: string }
  // evento di quartiere a tema di #97 (la scelta va a chi ha più vie del quartiere)
  | { kind: 'event'; eventId: 'festa' | 'lavori' | 'mercatino' | 'manutenzione' };

export interface ChainOptionDef {
  id: 'a' | 'b';
  // soldi subito: positivo = incassa, negativo = paga
  now: number;
  // conseguenza ritardata
  later: {
    // giri di attesa (si risolve all'inizio del giro offerto + delay)
    delay: number;
    amount: number;
    // condizione: se non vale alla scadenza, la conseguenza decade
    ifOwnsGroupStreet?: string;
  };
}

export interface ChainDef {
  id: string;
  boardId: CityId;
  trigger: ChainTrigger;
  options: [ChainOptionDef, ChainOptionDef];
  // opzione applicata se il giocatore non sceglie entro la fine del suo turno (sempre sostenibile)
  fallback: 'a' | 'b';
}

export interface PendingChain {
  chainId: string;
  player: number;
  offeredRound: number;
  // true quando il giocatore ha già avuto il turno dopo l'offerta: alla fine di quel turno vale il fallback
  armed: boolean;
}

export interface ScheduledConsequence {
  chainId: string;
  option: 'a' | 'b';
  player: number;
  dueRound: number;
  amount: number;
  ifOwnsGroupStreet?: string;
}

export interface ResolvedConsequence {
  chainId: string;
  option: 'a' | 'b';
  player: number;
  round: number;
  amount: number;
  outcome: 'paid' | 'void';
}

// Stato delle catene dentro GameState.chains.
export interface ChainsState {
  pending: PendingChain[];
  scheduled: ScheduledConsequence[];
  // ultime risolte (al massimo MAX_RESOLVED_CHAINS)
  resolved: ResolvedConsequence[];
  // quante conseguenze sono state risolte in tutto (cresce soltanto)
  total?: number;
}

// Opzione come la vede l'interfaccia.
export interface ChainChoiceView {
  chainId: string;
  option: 'a' | 'b';
  now: number;
  later: number;
  delay: number;
  // false se adesso non se la può permettere
  legal: boolean;
  // costo massimo possibile (subito + dopo, solo la parte da pagare)
  maxCost: number;
  fallback: boolean;
}

// ---------- C5: previsione economica ----------

export type ForecastFactorCode = 'rent' | 'income' | 'salary' | 'tax' | 'cards' | 'jail' | 'loan' | 'chain' | 'dividend';

export interface ForecastBand {
  // giri di orizzonte (1 o 3)
  rounds: number;
  // contanti stimati: 10°, 50° e 90° percentile
  p10: number;
  p50: number;
  p90: number;
  // probabilità di finire sotto zero almeno una volta nell'orizzonte (0-1)
  deficit: number;
}

export interface CertainItem {
  kind: 'loan' | 'chain' | 'wealthTax';
  round: number;
  // segno: positivo incasso, negativo uscita
  amount: number;
  ref?: string;
}

export interface Forecast {
  player: number;
  // firma dello stato da cui è calcolata (vedi forecastKey): diversa = previsione vecchia
  key: string;
  seed: number;
  samples: number;
  cash: number;
  bands: ForecastBand[];
  // importi garantiti (regole, scadenze): non sono stime
  certain: CertainItem[];
  // fattori principali sul primo orizzonte, dal più pesante (media per giro)
  factors: { code: ForecastFactorCode; amount: number }[];
}

// ---------- C6: piani dei computer ----------

export type BotPlanKind = 'build' | 'complete' | 'reserve' | 'project' | 'chain' | 'trade' | 'stageGoal';

export interface BotPlan {
  kind: BotPlanKind;
  // obiettivo del piano (quartiere, progetto, catena…)
  target: string;
  score: number;
  // perché il piano è cambiato rispetto al precedente (codici misurabili)
  reasons: string[];
  // quanto si perde abbandonandolo adesso (soldi già messi, vie già prese)
  abandonCost: number;
  // azione legale da fare se il piano non si può seguire
  fallback: Action;
  // prossima azione del piano (assente per la riserva)
  action?: Action;
}

// ---------- C7: alternative di scambio ----------

export interface TradeSideMetrics {
  cash: number;
  worth: number;
  // costo per riscattare le ipoteche ricevute
  redeemCost: number;
  // affitto atteso per giro dalle proprie caselle
  expectedRent: number;
  // quartieri completi
  groups: number;
  // affitto atteso da pagare nei prossimi turni (rentExposure.expected)
  risk: number;
}

export interface TradeAlternative {
  offer: { to: number; give: TradeSide; get: TradeSide };
  // chi propone e chi riceve: prima e dopo
  from: { before: TradeSideMetrics; after: TradeSideMetrics };
  to: { before: TradeSideMetrics; after: TradeSideMetrics };
  // utilità reciproca (più alta = meglio per entrambi)
  mutual: number;
  verdict: 'fair' | 'unfair';
  // firma dello stato: se cambia, la bozza è superata
  key: string;
}

// ---------- C8: allenamento ----------

export interface ChoiceEstimate {
  action: Action;
  // patrimonio medio dopo l'orizzonte, con gli stessi campioni casuali
  meanWorth: number;
  // intervallo al 90% della media
  low: number;
  high: number;
  winRate: number;
  bankruptRate: number;
  reasons: string[];
}

export interface ChoiceComparison {
  samples: number;
  horizonRounds: number;
  choices: ChoiceEstimate[];
  // indice della scelta migliore, null se la differenza sta dentro l'incertezza
  best: number | null;
  // vantaggio minimo garantito (al 90%) della migliore sulle altre, a campioni appaiati
  edge?: number;
}

export interface ExerciseDef {
  id: string;
  boardId: CityId;
  // stato di partenza (come una tappa) e mosse da rigiocare prima della domanda
  setup: StageSetup;
  // casella su cui deve arrivare il primo lancio del posto 0 (la posizione di partenza si calcola dal seme)
  landOn?: string;
  players: number;
  moves: Action[];
  // scelte legali da confrontare (almeno due)
  choices: Action[];
  // suggerimenti progressivi (chiavi di traduzione)
  hints: [string, string, string];
}

export interface ExerciseAttempt {
  exerciseId: string;
  // 1 = prima prova, 2 = seconda
  attempt: 1 | 2;
  choice: number;
  correct: boolean;
  hintsUsed: number;
}

// ---------- C9: specializzazioni della carriera ----------

export const SPEC_PATHS = ['costruttore', 'negoziatore', 'amministratore'] as const;
export type SpecPath = (typeof SPEC_PATHS)[number];

export type SpecMetric = 'built' | 'groups' | 'hotels' | 'trades' | 'auctionsWon' | 'fairTrades' | 'noMortgageGames' | 'cashFinish' | 'wins' | 'games';

export interface SpecNodeDef {
  id: string;
  path: SpecPath;
  // 1-6
  tier: number;
  metric: SpecMetric;
  target: number;
  // nodi da avere prima (id)
  requires: string[];
  // premio estetico (id stabile)
  reward: string;
}

export interface SpecNodeView {
  id: string;
  path: SpecPath;
  tier: number;
  state: 'locked' | 'progress' | 'done';
  value: number;
  target: number;
  requires: string[];
  reward: string;
}

// Contributo di una partita (chiave = careerGameKey): sommando per chiave unica non c'è doppio premio.
export type SpecGame = Partial<Record<SpecMetric, number>>;

export interface SpecProgress {
  version: number;
  // partite recenti per chiave (al massimo MAX_SPEC_GAMES)
  games: Record<string, SpecGame>;
  // totali delle partite più vecchie uscite dalla lista, per dispositivo (l'unione prende il massimo)
  archived: Record<string, SpecGame>;
  source: string;
  // premi già consegnati
  rewards: string[];
}

// ---------- C10: sfide e record ----------

export interface ChallengeDef {
  // "<anno>-<ciclo>-<giorno>" con ciclo di 4 settimane e giorno 1-28 (es. "2026-13-05")
  id: string;
  contentVersion: number;
  boardId: CityId;
  // obiettivo e regole della combinazione (una delle COMBOS)
  combo: string;
  goal: StageGoal;
  rules: Partial<GameRules>;
  seed: number;
  maxRounds: number;
  // data locale (YYYY-MM-DD)
  date: string;
}

export interface ChallengeAttempt {
  challengeId: string;
  // chiave di equivalenza: stessa sfida, versione e regole
  equivalence: string;
  score: number;
  rounds: number;
  date: string;
  // premio dato (solo nel giorno della sfida e una volta)
  rewarded: boolean;
  gameKey: string;
}

export interface ChallengeProgress {
  version: number;
  attempts: ChallengeAttempt[];
  best: Record<string, { score: number; rounds: number; date: string }>;
}

// ---------- C11: replay avanzato ----------

export interface ReplayChapter {
  id: 'apertura' | 'sviluppo' | 'finale';
  fromState: number;
  toState: number;
  fromRound: number;
  toRound: number;
}

export interface TurningPoint {
  state: number;
  move: number;
  round: number;
  players: number[];
  // variazioni dovute alla mossa
  cashDelta: number[];
  worthDelta: number[];
  // ragione verificabile (tipo e dati)
  reason: { code: 'leadChange' | 'swing' | 'groupCompleted' | 'bankrupt' | 'bigRent' | 'auctionWon' | 'trade'; spaceId?: string; group?: string; amount?: number };
}

export interface MoveComparison {
  move: number;
  // patrimonio per giocatore dopo la mossa giocata e dopo l'alternativa (stessi dadi)
  played: number[];
  alternative: number[];
  legal: boolean;
}

// ---------- C12: salvataggi ----------

export type SaveCode = 'ok' | 'recovered' | 'invalid' | 'quota' | 'unavailable' | 'future' | 'unchanged';

export interface SaveResult {
  code: SaveCode;
  key: string;
  // byte scritti (0 se niente)
  bytes: number;
}

export interface LoadResult<T> {
  code: SaveCode;
  key: string;
  data: T | null;
  // da dove arriva: copia principale, copia precedente o niente
  from: 'primary' | 'backup' | 'none';
}

export interface ImportSummary {
  code: SaveCode;
  // cosa entrerebbe: chiave → numero di elementi
  adds: Record<string, number>;
  // conflitti (stesso elemento diverso) e come si risolvono
  conflicts: { key: string; item: string; resolution: 'keepMine' | 'takeTheirs' | 'merge' }[];
}

// ---------- C13: continuità online ----------

export interface NetAck {
  t: 'ack';
  seq: number;
  // host a cui si riferisce (niente conferme incrociate tra tavoli)
  host: string;
}

export interface NetResendRequest {
  t: 'resend';
  from: number;
  host: string;
}

// ---------- C14-C15: audio ----------

export type AudioPlane = 'fondo' | 'attivita' | 'primoPiano';

export interface AudioEnvironment {
  // 0-1
  wind: number;
  // 0-1 (pioggia o neve)
  rain: number;
  // 0 = notte, 0.5 = giorno, 1 = notte (ciclo); oppure fase esplicita
  dayPhase: number;
  // distanza della camera dal centro del tabellone, in unità di scena
  distance: number;
  // posizione del centro rispetto alla camera (x a destra, z avanti)
  x: number;
  z: number;
}

// Ambiente di partenza (vento leggero, giorno, telecamera a media distanza).
export const DEFAULT_ENVIRONMENT: AudioEnvironment = { wind: 0.2, rain: 0, dayPhase: 0.5, distance: 18, x: 0, z: 10 };

export type MusicState = 'esplorazione' | 'progetto' | 'asta' | 'rischio' | 'vittoria';

export interface PlaneMix {
  plane: AudioPlane;
  // sorgenti tematiche del piano per la città (es. "acqua", "approdi", "mercato")
  sources: string[];
  gain: number;
  pan: number;
  lowpass: number;
}

// Azione completa con id della mossa, utile ai riferimenti tra moduli.
export type { Action };
