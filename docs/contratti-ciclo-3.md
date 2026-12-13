# Contratti del terzo ciclo (logica e regia per Codex)

Ramo `ia/logica-ciclo-3`, base `258c242` (merge della PR #103). Versione finale (L14, 13 dic 2026): tipi, firme,
unità ed esempi di tutto ciò che l'interfaccia userà in questo ciclo, come sono nel codice. Rispetto alla prima
consegna (L1) sono cambiati solo parametri facoltativi e campi in più (elencati in fondo, "Cambi rispetto a L1").
La guida passo per passo per collegarli all'interfaccia è [`guida-codex-ciclo-3.md`](guida-codex-ciclo-3.md). Tutti i tipi stanno in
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

Carica: `const { describeStep, BeatDeduper } = await import('../engine/beats')` all'inizio della partita (non è nel
pacchetto iniziale e non è esportato da `src/engine/index.ts`). Puro: dipende solo da stato prima, stato dopo,
azione e contesto.

| Funzione | Firma | Note |
|---|---|---|
| `describeStep` | `(prev, next, action: Action \| null, ctx, opts?: { step?: number }) => Beat[]` | copione ordinato della mossa; `action` null = sconosciuta (spettatore online). `step` = numero della mossa nel registro: dà id stabili `"<step>:<i>"`; senza, id da `eventCount` + impronta dello stato |
| `beatsMoney` | `(beats, players: number) => MoneyChange[]` | stessi valori di `moneyChanges(prev, next)` |
| `beatsMoments` | `(beats) => Moment[]` | stessi valori di `bigMoments(prev, next, ctx)` |
| `BEAT_MS` | `Record<BeatType, BeatTiming>` | durate di base (ms) per tipo e velocità |
| `BeatDeduper` | `.fresh(beats): Beat[]`, `.rewind(step)`, `.reset()` | scarta le battute già mostrate (stato rimandato online, ridisegno); dopo "Annulla" `rewind(mossa a cui si torna)` |
| `moneyChanges`, `bigMoments` | in `src/engine/moments.ts` (puro) | `src/ui/moments.ts` li riesporta come prima |

Ordine: quello in cui le cose succedono nel motore (stesso ordine delle righe del registro); pagamenti rimandati
(stipendio passando dal Via, Mercato coperto, rata del prestito) subito dopo il movimento che li causa; poi progetti,
scelte di catena, passaggi di proprietà, conseguenze, dividendi, momenti forti e fine partita. Esempio:

```ts
describeStep(prev, next, { type: 'roll' }, ctx, { step: 128 });
// [
//   { id: '128:0', type: 'dice', dice: [3, 4], double: false, players: [1], weight: 'normal', ms: { normal: 400, fast: 200, instant: 0 } },
//   { id: '128:1', type: 'move', players: [1], spaces: ['lg-…'], path: [5, 6, …, 12], passGo: false, … },
//   { id: '128:2', type: 'payment', from: 1, to: 2, amount: 80, reason: 'rent', spaces: ['lg-…'], weight: 'normal', … },
// ]
```

Garanzie (`tests/battute.test.ts`, 300 registri delle tre città con 7 combinazioni di regole; più i controlli
profondi del laboratorio, `checkBeats`):
- per ogni posto la somma dei `payment` è la variazione dei soldi; lo stesso per il piatto (`'pot'`); nessun
  pagamento con motivo `'other'`;
- ogni casella che cambia padrone compare in una battuta `buy`, `auctionEnd` o `transfer`;
- momenti forti uguali agli avvisi di oggi; id unici e uguali in partita, replay e online; nessun dato privato
  (le offerte chiuse non hanno importo).

## 2. Ritmo (L3) — `src/engine/pace.ts`

| Funzione | Firma | Note |
|---|---|---|
| `paceStep` | `(beats, opts: PaceOptions, think = 0) => StepPace` | quando parte ogni battuta (`at`), quanto dura (`ms`), se si salta, gruppo, durata totale e battuta su cui avvicinare la telecamera (`focus`) |
| `thinkTime` | `(state, action, opts: PaceOptions, ctx?) => number` | pausa del computer prima della mossa (ms, al massimo 2.200; 0 nei replay); con `ctx` conta il prezzo della casella |
| `decisionKind` | `(state, action) => DecisionKind` | |
| `SPEED_FACTOR` | `Record<PaceSpeed, number>` | lenta 0,6, normale 1, veloce 2, istantanea ∞ (come `SPEEDS`) |

`PaceOptions = { speed, reducedMotion?, onlyBots?, replay? }`. Non dipende dal frame rate. Con `reducedMotion` le
durate scendono (passi raggruppati) senza togliere battute; a `veloce` le battute `small` hanno `skipped: true`; a
`istantanea` durata 0 e un fotogramma per gruppo. Misure (`tests/ritmo.test.ts`, persona al posto 0, 12 partite):
mossa media 2 giocatori 3,96 s (solo computer 2,24), 4 giocatori 3,48 s (2,01), 8 giocatori 2,84 s (1,58).

## 3. Motore in background (L4) — `src/analysis/engineClient.ts`

```ts
const { createEngineClient } = await import('../analysis/engineClient');
const engine = createEngineClient();          // { worker?: boolean | () => WorkerLike, startTimeoutMs?: 4000 }
await engine.ready;                           // 'worker' | 'direct'
const action = await engine.botAction(state, ctx, { key: 'mossa' });
const plans = await engine.botPlans(state, ctx, seat, budget?);
const f = await engine.forecast(state, ctx, seat, forecastOptions?, { key: 'previsione' });
const cmp = await engine.compareChoices(state, ctx, choices, compareOptions?);
const alts = await engine.tradeAlternatives(state, ctx, from, tradeOptions?);
const index = await engine.replayIndex({ initial, actions }, ctx);   // ReplayIndex pronto
engine.dispose();
```

L'ultimo argomento facoltativo di ogni metodo è `{ key?: string; signal?: AbortSignal }`: una richiesta con la
stessa `key` sostituisce quella in corso, che finisce con `EngineError` codice `superseded` (`aborted` con il
segnale, `failed` se il calcolo lancia, `disposed` dopo `dispose`). Risultati identici al calcolo diretto
(`tests/motore-background.test.ts`). Se il Worker non parte (browser vecchio, errore, nessun segnale entro
`startTimeoutMs`) il client passa da solo al calcolo diretto. Un contesto con `rng` proprio si calcola sempre
direttamente. Il Worker è un file a parte (`engineWorker-*.js`, circa 200 KB, non nel pacchetto iniziale);
`vite.config.ts` ha `worker: { format: 'es' }`.

## 4. Suoni dell'interfaccia (L5) — `src/ui/uiSounds.ts` (caricato con l'audio)

| Funzione | Firma | Note |
|---|---|---|
| `audio.cue` | `(cue: UiCue, where?: SpatialInput, weight: BeatWeight = 'normal') => boolean` | suono breve; false se non è partito (prima del primo tocco, effetti spenti, filtrato) |
| `audio.playBeat` | `(beat: Beat, where?: SpatialInput) => UiCue \| null` | suona la battuta (con il suo peso) e dice quale suono |
| `cueForBeat` | `(beat) => UiCue \| null` | mappa completa battuta → suono (null = solo immagine) |
| `CUE_RECIPES`, `cueScale`, `cueDuration`, `cuePeak` | | ricette di sintesi (nessun file) e volume uniforme |
| `CueGate.forPace` | `(speedFactor, replay?) => CueGate` | lo usa `audio.setPace`: a veloce niente battute piccole e al massimo 5 suoni al secondo; replay e istantanea solo i momenti forti (vittoria e fallimento sempre) |

Suoni: `tap`, `panelOpen`, `panelClose`, `diceRoll`, `diceStop`, `step`, `coinSmall` (< Ƒ100), `coinMedium` (< Ƒ300),
`coinLarge`, `cardFlip`, `stamp`, `gavel`, `build`, `jailSiren`, `bankrupt`, `victory`. Codex decide quando chiamare
`tap`, `panelOpen`, `panelClose` e `diceStop` (fine dell'animazione dei dadi); le battute si collegano con
`playBeat`. Limite di voci e abbassamento della musica come gli effetti del ciclo 2.

## 5. Vibrazioni (L6) — `src/ui/haptics.ts`

`new Haptics({ navigator?, now?, enabled?, storage? })`: `.fire(event) => boolean`, `.forBeat(beat, mySeat: number |
null) => HapticEvent | null`, `.setEnabled(on)`, `.enabled`, `.supported`; `hapticForBeat(beat, seat)` (puro),
`hapticDefault(isPhone)`, `isPhoneDevice(win?)`, `HAPTIC_PATTERNS`, `PREF_HAPTICS = 'sdrogopoli-vibrazioni'`
(`'1'`/`'0'`, assente = acceso sui telefoni, spento sui computer). Al massimo una vibrazione ogni 300 ms; nessuna
sequenza oltre 500 ms. Eventi: `yourTurn`, `diceStop`, `bigRent` (affitto da Ƒ200 pagato o incassato), `buy`,
`auctionWon`, `gameOver`. Su iPhone `navigator.vibrate` non esiste: `supported` è false e non succede nulla
(l'opzione si può nascondere).

## 6. Vista privata dei telefoni (L7) — `src/net/privateView.ts`

| Funzione | Firma | Note |
|---|---|---|
| `privateView` | `(state, ctx, seat, n, extra?: PrivateExtras) => PrivateSeatView` | solo i dati di quel posto; `PrivateExtras = { forecast?, advice?: Message, tradeIdeas? }` |
| `isPrivateFor` | `(field, seat, viewer: number \| null, phoneSeats?) => boolean` | `SEAT_ONLY` = obiettivo segreto, previsione, catene, consiglio |
| `screenHides` | `(state, phoneSeats) => Record<number, PrivateField[]>` | cosa lo schermo grande non mostra per ogni posto con telefono |
| `leaksPrivate` | `(view, viewer) => string[]` | per le prove |
| `cleanPrivateView` | `(raw, mySeat) => PrivateSeatView \| null` | controllo sul telefono |

Rete: l'oste mette la vista nello stato mandato al dispositivo seduto a quel posto (`{ t: 'state', …, priv }`):
arriva, si perde o si rimanda insieme allo stato. `HostRoom.privateExtras = (state, seat) => PrivateExtras` aggiunge
previsione, consiglio e idee di scambio (`false` spegne le viste private); `HostRoom.refreshPrivate(seat?)` manda
`{ t: 'private', view }` quando i dati in più arrivano dopo (per esempio dal motore in background).
`GuestRoom.priv` e `onPrivate(view)`; viste di altri posti, malformate o più vecchie si scartano. Mai a chi guarda.
Provato su 50 partite con 3 telefoni e uno spettatore (`tests/vista-privata.test.ts`).

## 7. Ripresa sicura (L8) — `src/progression/resume.ts`

| Funzione | Firma | Note |
|---|---|---|
| `ResumeWriter` | `new ResumeWriter(store, { now?, minGapMs = 500, setTimer?, clearTimer?, onWrite? })`: `.push(rec)`, `.flush()`, `.clear()`, `.pending`, `.last` | una scrittura al massimo ogni 500 ms, l'ultima mossa non si perde |
| `attachLifecycle` | `(writer, window, document?) => () => void` | `flush` su `pagehide`, `beforeunload` e schermo spento (`visibilitychange`) |
| `readResume` | `(store, ctx?) => LoadResult<ResumeRecord>` | con `ctx` controlla che il registro rigiocato arrivi allo stato, se no copia precedente (`recovered`) |
| `resumePoint` | `(state, ctx?) => ResumePoint` | per il messaggio "Riprendi: asta in corso…" |
| `clearResume` | `(store)` | partita finita |
| `localRecord` | `(kind: 'local' \| 'campaign' \| 'training', board, initial, actions, state, savedAt, extra?)` | `extra`: `stageId`, `exerciseId`, `boardData` |
| `tableRecord`, `tableSnapshot` | record del tavolo (telefoni, online) da e per `HostRoom.snapshot()`/`restore()` | `table.moves`, `table.limitMs` |

Chiave `sdrogopoli-ripresa`, protetta (`safeStore`: copia precedente, niente testo rotto, spazio finito senza
perdite). Provato con interruzioni in ogni fase (tiro, acquisto, asta, scambio, catena, debito, fine turno,
ipoteca) per partite locali, campagna, allenamento, telefoni e online (`tests/ripresa.test.ts`).

## 8. Profilo su un altro dispositivo (L9) — `src/net/profileTransfer.ts`

```ts
const code = transferCode();                                    // 10 caratteri
const link = transferLink(location.href, code);                 // …#trasferisci=<codice> nel QR
const sender = new ProfileSender(new TrysteroTransport(code), JSON.stringify(bundleFile(myBundle)), { rules: loadMyRules() });
const receiver = new ProfileReceiver(new TrysteroTransport(code), { mine, ops, store: localStorage, rules: loadMyRules() });
receiver.onStatus((s) => …);  // s.code: TransferCode, s.summary per 'preview' e 'applied'
sender.confirm(); receiver.confirm();   // tutti e due: solo ora parte il file
receiver.confirm();                     // con l'anteprima davanti: importa
```

Codici: `waiting` → `connected` (o `versionMismatch`) → conferme → `sent` (chi manda) / `preview` (chi riceve) →
`applied` o `nothingNew` (rifatto due volte), oppure `declined`, `invalid`, `future`, `timeout` (2 minuti). Il
riassunto è quello di `previewImport` più `adds.rules` (regole salvate nuove, unite per nome, le mie restano).
`parseTransferHash(location.hash)` riconosce il link. Un terzo dispositivo nella stanza è ignorato.

## 9. Rete (L10) — `src/net/continuity.ts`, `host.ts`, `guest.ts`, `chat.ts`

- L'oste che ricarica riprende il tavolo da `readResume` → `tableSnapshot` → `HostRoom.restore`: stessi posti, stesso
  `hostSeat`; gli ospiti rientrano da soli con la loro chiave (si ripresentano anche se la prima presentazione si perde).
- `RateLimiter(burst, everyMs)` in `chat.ts`: reazioni al massimo 3 di fila poi una ogni 4 s (oltre a una ogni
  1,5 s); oltre, l'oste risponde `{ t: 'slowDown', retryMs }`, `GuestRoom.say` restituisce false fino a
  `slowUntil` e chiama `onSlowDown(ms)`. Messaggi a raffica (non mosse né conferme) oltre 40 di fila e 20 al
  secondo si scartano (`host.dropped`).
- `compareVersions(host: SiteVersion, guest: SiteVersion) => 'same' | 'guestOld' | 'hostOld' | 'incompatible'`;
  il `bye` per versione diversa porta `verdict` (`GuestRoom.closedVerdict`): con `guestOld` "ricarica la pagina",
  con `hostOld` "chi ha creato il tavolo deve ricaricare". Testi proposti in `testi-ciclo-3.md`. `hello` porta
  `build` (momento della build).

## 10. Stati di prova (L12) — `tests/fixtures/ciclo3/`

25 stati (elenco in `tests/fixtures/ciclo3/elenco.md`), generati con `npm run stati` da semi fissi (sempre uguali).
Ogni file: `{ nome, descrizione, punto, localStorage, sessionStorage?, telefono? }`; le partite sono salvataggi v2
completi più il record di ripresa. `e2e/stati.ts`: `loadFixture(page, nome, { prefs?, resume? })` scrive i dati e
riapre il gioco (premendo "Riprendi" se c'è); `openPhone(context, nome)` apre il telefono di uno stato con
telefono (serve la rete WebRTC).

## 11. Vantaggio del primo posto (L11) — `seatBonusFor`

Nessuna regola nuova in `GameRules`. `seatBonusFor(rules, base)` in `src/engine/projects.ts` restituisce il bonus
di posto da usare nella preparazione: `base × CITY_SEAT_BONUS_FACTOR` (2) se `rules.projects` è acceso, `base` com'è
altrimenti (partita classica identica). Scelte e misure in [`bilanciamento-ciclo-3.md`](bilanciamento-ciclo-3.md).

## Cambi rispetto a L1

- `describeStep` ha il 5° parametro `{ step }`; `beatsMoney(beats, players)`; `beatsMoments(beats)` senza `next`;
  `BeatDeduper.rewind(step)`.
- `thinkTime` ha il 4° parametro facoltativo `ctx`.
- `audio.cue` ha il 3° parametro `weight` e restituisce boolean; `audio.playBeat` restituisce il suono.
- La vista privata viaggia dentro lo stato (`priv`); il messaggio `private` resta per `refreshPrivate`.
- `ResumeRecord.table` ha `moves` e `limitMs`; `ResumeRecord.boardData`.
- `GuestRoom.say` restituisce boolean.
