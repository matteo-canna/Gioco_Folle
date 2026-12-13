# Contratti del terzo ciclo (logica e regia per Codex)

Ramo `ia/logica-ciclo-3`, base `258c242` (merge della PR #103). Prima consegna (L1): tipi, firme, unità ed
esempi di tutto ciò che l'interfaccia userà in questo ciclo. Dopo questo commit le firme non cambiano in modo
incompatibile: si aggiungono solo campi o parametri facoltativi. Tutti i tipi stanno in
[`src/contracts/cycle3.ts`](../src/contracts/cycle3.ts):

```ts
import type { Beat, StepPace, PrivateSeatView, ResumeRecord, UiCue, HapticEvent } from '../contracts/cycle3';
```

Regole comuni (come nel ciclo 2):
- Nessun DOM nei moduli di `src/engine`, `src/analysis`, `src/net`, `src/progression`. Orologio, `navigator`,
  `localStorage`, `Worker` e `AudioContext` arrivano come parametri o hanno un sostituto nei test.
- Unità: soldi in foulbucks interi (Ƒ, sempre positivi negli importi delle battute: il verso lo danno `from`/`to`),
  tempi dell'interfaccia in **millisecondi**, tempi audio in secondi, volumi 0-1.
- Una partita classica con le opzioni nuove spente resta identica: `npm run impronte` non cambia.
- Peso iniziale: tutto ciò che è nuovo si carica con `import()` quando serve (vedi la colonna "carica").
- Errori: le funzioni pure non lanciano eccezioni per dati sbagliati; restituiscono `null`, un elenco o un codice.

## 0. Matrice di partenza (13 dic 2026)

Cosa del ciclo 2 l'interfaccia usa già. "main" = `258c242`; "PR #100" = ramo `ia/regia-citta-interfaccia-v2`
di Codex (commit `09fc403`, non unito). Ricerca dei nomi nei file di `src/ui` (esclusi i moduli audio e prefs,
che sono la logica stessa).

| Funzione del ciclo 2 | main | solo PR #100 | manca |
|---|---|---|---|
| `ensureCityRules` / `usesCityRules` (regole della città) | sì (`session.open`, online) | anche nella preparazione | |
| Progetti: `contributionLimit`, `contributionMin` | | sì | |
| Progetti: `projectView`, `fairShareLeft` | | | sì (il pannello legge lo stato direttamente) |
| Catene: `chainChoices`, azione `chooseChain` | | sì | |
| Previsione: `forecast` | | sì | |
| Previsione: `forecastKey`, `isForecastStale` | | | sì (si ricalcola sempre) |
| Piani del computer: `botPlans` (motivi) | | | sì |
| Alternative di scambio: `tradeAlternatives` | | sì | |
| Allenamento: `EXERCISES`, `exerciseStart`, `compareChoices`, `hintFor`, `gradeExercise` | | sì | |
| Campagna: `stageViews`, `createStageGame`, `recordStage`, `loadCampaign` | | sì | |
| Campagna: `StageTracker` (avanzamento in partita) | | | sì (valuta solo a fine partita) |
| Specializzazioni: `specViews`, `recordSpecGame` | | sì | |
| Specializzazioni: `suggestedPath` | | | sì |
| Sfide: `challengeFor`, `recordChallenge`, `challengeArchive` | | sì | |
| Replay: `ReplayIndex`, `chapters` | | sì | |
| Replay: `turningPoints`, `compareMove` | | | sì |
| Salvataggi: `safeWrite`/`safeRead` | sì (dentro `prefs.ts`) | | |
| Importazione: `previewImport`, `applyImport` | | | sì |
| Audio: `setEnvironment`, `setMusicState`, `musicStateFor`, `setPace` | | sì | |
| Rete: `publicSnapshot`, `versionCheck`, conferme | sì (dentro `host.ts`/`guest.ts`) | | |
| Momenti: `moneyChanges`, `bigMoments`, `animateMoney` | sì | sì | |
| Telefoni: `phoneSeats`, `HostRoom.startLocal` | sì | sì | |

## 1. Battute della mossa (L2) — `src/engine/beats.ts`

Carica: `const { describeStep } = await import('../engine/beats')` all'inizio della partita (non è nel pacchetto
iniziale). Puro: dipende solo da stato prima, stato dopo, azione e contesto (tabellone e carte).

| Funzione | Firma | Note |
|---|---|---|
| `describeStep` | `(prev: GameState, next: GameState, action: Action \| null, ctx: GameContext) => Beat[]` | copione ordinato della mossa; `action` null = sconosciuta (online da spettatore) |
| `beatsMoney` | `(beats: Beat[]) => MoneyChange[]` | stessi valori di `moneyChanges(prev, next)` |
| `beatsMoments` | `(beats: Beat[], next: GameState) => Moment[]` | stessi valori di `bigMoments(prev, next, ctx)` |
| `BEAT_MS` | `Record<BeatType, BeatTiming>` | durate di base per tipo |
| `BeatDeduper` | `new BeatDeduper()`, `.fresh(beats): Beat[]`, `.reset()` | scarta le battute già mostrate (annulla, ricarica, stato rimandato online) |

Ordine delle battute: quello in cui le cose succedono nel motore (stesso ordine delle righe del registro), con le
battute derivate dallo stato (passaggi di proprietà, momenti forti, fine partita) in fondo. Esempio, un lancio che
porta su una via di un altro giocatore:

```ts
describeStep(prev, next, { type: 'roll' }, ctx);
// [
//   { id: '128:0', type: 'dice', dice: [3, 4], double: false, players: [1], weight: 'normal', ms: { normal: 700, fast: 350, instant: 0 } },
//   { id: '128:1', type: 'move', players: [1], spaces: ['via-dei-pescatori'], path: [5, 6, 7, …, 12], passGo: false, … },
//   { id: '128:2', type: 'payment', from: 1, to: 2, amount: 80, reason: 'rent', spaces: ['via-dei-pescatori'], weight: 'normal', … },
// ]
```

Garanzie (provate su 300 registri delle tre città in `tests/battute.test.ts`):
- per ogni posto, la somma dei `payment` (incassi meno uscite) è uguale alla variazione dei soldi; lo stesso per il
  piatto della Panchina del Parco (`'pot'`);
- ogni casella che cambia padrone compare in una battuta `buy`, `auctionEnd` o `transfer`;
- stessi id per la stessa mossa (partita, replay, online), nessun dato privato: le offerte chiuse non hanno importo.

## 2. Ritmo (L3) — `src/engine/pace.ts`

| Funzione | Firma | Note |
|---|---|---|
| `paceStep` | `(beats: Beat[], opts: PaceOptions, think?: number) => StepPace` | tempi di ogni battuta, durata totale, battuta su cui avvicinare la telecamera |
| `thinkTime` | `(state: GameState, action: Action, opts: PaceOptions) => number` | pausa del computer prima della mossa, in ms (0 per le persone e nei replay) |
| `decisionKind` | `(state: GameState, action: Action) => DecisionKind` | |
| `SPEED_FACTOR` | `Record<PaceSpeed, number>` | lenta 0,6, normale 1, veloce 2, istantanea ∞ (come `SPEEDS`) |

Non dipende dal frame rate: solo battute e preferenze. Con `reducedMotion` le durate scendono (passi della pedina
raggruppati) senza togliere battute. A velocità `veloce` le battute `small` hanno `skipped: true`; a `istantanea`
le battute si raggruppano (`group`) e la durata totale è al massimo un fotogramma per gruppo.

## 3. Motore in background (L4) — `src/analysis/engineClient.ts`

```ts
const { createEngineClient } = await import('../analysis/engineClient');
const engine = createEngineClient();          // prova il Worker, altrimenti calcola direttamente
await engine.ready;                           // 'worker' | 'direct'
const action = await engine.botAction(state, ctx);              // come chooseBotAction(state, ctx)
const f = await engine.forecast(state, ctx, seat, opts);        // come forecast(...)
const cmp = await engine.compareChoices(state, ctx, choices, opts);
const alts = await engine.tradeAlternatives(state, ctx, from, opts);
const index = await engine.replayIndex({ initial, actions }, ctx);  // ReplayIndex pronto
engine.dispose();
```

Ogni metodo accetta un ultimo argomento facoltativo `{ key?: string; signal?: AbortSignal }`: una richiesta con la
stessa `key` di una ancora in corso la sostituisce, e la vecchia finisce con `EngineError` codice `superseded`
(`aborted` se il segnale si è attivato, `failed` se il calcolo ha lanciato, `disposed` dopo `dispose`). Il risultato
è identico a quello del calcolo diretto (provato in `tests/motore-background.test.ts`). Se il Worker non parte
(browser vecchi, app per Mac senza Worker, test) il client passa da solo al calcolo diretto.

## 4. Suoni dell'interfaccia (L5) — `src/ui/uiSounds.ts` (caricato con l'audio)

| Funzione | Firma | Note |
|---|---|---|
| `audio.cue` | `(cue: UiCue, where?: SpatialInput) => void` | suono breve dell'interfaccia; silenzioso prima del primo tocco |
| `cueForBeat` | `(beat: Beat) => UiCue \| null` | mappa completa battuta → suono |
| `audio.playBeat` | `(beat: Beat, where?: SpatialInput) => void` | suona la battuta rispettando raffiche e voci |
| `CUE_RECIPES` | `Record<UiCue, CueRecipe>` | ricette di sintesi (nessun file) |

Codex decide quando chiamare `tap`, `panelOpen`, `panelClose`; le battute si collegano con `playBeat`.

## 5. Vibrazioni (L6) — `src/ui/haptics.ts`

`new Haptics({ navigator?, now?, enabled? })`: `.fire(event: HapticEvent)`, `.forBeat(beat, mySeat)`,
`.setEnabled(on)`; `hapticDefault(isPhone)`; `HAPTIC_PATTERNS`. Al massimo una vibrazione ogni 300 ms. Preferenza
`sdrogopoli-vibrazioni` (`'1'`/`'0'`), assente = acceso sui telefoni, spento sui computer.

## 6. Vista privata dei telefoni (L7) — `src/net/privateView.ts`

| Funzione | Firma | Note |
|---|---|---|
| `privateView` | `(state, ctx, seat, n, extra?: { forecast?, advice?, tradeIdeas? }) => PrivateSeatView` | solo i dati di quel posto |
| `screenHides` | `(state, phoneSeats: number[]) => Record<number, PrivateField[]>` | cosa lo schermo grande non mostra per ogni posto con telefono |
| `isPrivateFor` | `(field: PrivateField, seat, viewer: number \| null, phoneSeats) => boolean` | |
| `leaksPrivate` | `(view: PrivateSeatView, viewer: number \| null) => string[]` | per le prove |

Messaggio nuovo `{ t: 'private'; view: PrivateSeatView }` spedito dall'oste solo al telefono di quel posto, dopo
ogni stato. Nessun messaggio `private` agli spettatori né agli altri posti.

## 7. Ripresa sicura (L8) — `src/progression/resume.ts`

`new ResumeWriter(store, { now?, minGapMs = 500, setTimer? })`: `.push(record: ResumeRecord)`, `.flush()`,
`.pending`; `readResume(store) => LoadResult<ResumeRecord>`, `resumePoint(state) => ResumePoint`,
`clearResume(store)`. Chiave `sdrogopoli-ripresa` (protetta, con copia precedente). Una scrittura al massimo ogni
500 ms, l'ultima mossa non si perde mai (`flush` su `pagehide`/`visibilitychange`).

## 8. Profilo su un altro dispositivo (L9) — `src/net/profileTransfer.ts`

`new ProfileSender(transport, bundleText)` e `new ProfileReceiver(transport, { mine, ops, imported, store })`:
`.status: TransferStatus`, `.onStatus(cb)`, `.confirm()`, `.decline()`. Il QR porta a `#trasferisci=<codice>`.
Nessun dato parte prima che entrambi abbiano confermato. Codici in `TransferCode`.

## 9. Rete (L10) — `src/net/continuity.ts`, `host.ts`, `chat.ts`

- `HostRoom.snapshot()`/`restore()` con la stessa chiave del tavolo: l'oste che ricarica riprende il tavolo.
- `RateLimiter` per chat e reazioni rapide (`allow(seat, now)`), messaggio `{ t: 'slowDown' }` a chi esagera.
- `compareVersions(host: SiteVersion, guest: SiteVersion) => VersionVerdict` e messaggio `bye` con chiave
  `net.oldVersion` per chi ha il sito vecchio.

## 10. Stati di prova (L12) — `tests/fixtures/ciclo3/`

Un file JSON per situazione (salvataggio v2 completo). `e2e/stati.ts`: `loadFixture(page, name)` scrive il
salvataggio nel browser e ricarica, senza pulsanti di prova nell'app.
