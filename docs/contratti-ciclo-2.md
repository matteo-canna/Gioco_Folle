# Contratti del secondo ciclo (logica per Codex)

Ramo `ia/campagna-simulazione-v2`, base `1e181e3` (PR #99). Versione finale della consegna.
Testi suggeriti per l'interfaccia: [`testi-ciclo-2.md`](testi-ciclo-2.md). Bilanciamento: [`bilanciamento-ciclo-2.md`](bilanciamento-ciclo-2.md).
Compatibilità: [`compatibilita-ciclo-2.md`](compatibilita-ciclo-2.md). Tutti i tipi stanno in
[`src/contracts/cycle2.ts`](../src/contracts/cycle2.ts) e si importano da lì:

```ts
import type { StageDef, CampaignProgress, Forecast, TradeAlternative /* … */ } from '../contracts/cycle2';
```

Regole comuni a ogni modulo:
- Nessun DOM, nessun Three.js, nessun orologio o fuso implicito: date e scarto orario arrivano come
  parametri (`now: Date`, `offsetMinutes`). Il caso arriva da un seme esplicito.
- Unità: soldi in foulbucks interi (Ƒ), tempo di gioco in **giri** (`state.round`) e **mosse**
  (indice nel registro `actions`), stati come indice di `replayStates` (0 = iniziale, n = dopo la mossa n−1),
  audio in secondi, guadagni lineari 0-1, frequenze in Hz.
- Valori assenti: campi facoltativi `undefined` (mai `null`, salvo dove indicato). Una partita
  classica con le opzioni nuove spente ha esattamente lo stesso stato e lo stesso risultato di prima.
- Errori: le funzioni pure non lanciano eccezioni per dati sbagliati; restituiscono `null`, un elenco
  di errori o un codice (`SaveCode`). Le **azioni** di gioco nuove lanciano `RuleError` come quelle di sempre.
- Salvataggio: chi scrive cosa è indicato per ogni modulo (colonna "salva").

## 0. Matrice di partenza (13 dic 2026)

`origin/main` = `1e181e3`: nessuna consegna dopo #99, quindi niente da togliere dagli obiettivi.

| Obiettivo | Già presente (riuso) | Da fare in questo ramo |
|---|---|---|
| C2 campagna | 4 scenari (`src/engine/scenarios.ts`), tornei, sfide giornaliere, missioni settimanali | 18 tappe, rami, medaglie, avanzamento, registri di completamento |
| C3 progetti | quote ed edifici speciali (regole facoltative) | 9 progetti, 3 fasi, contributi come azione del motore |
| C4 catene | carte delle mappe (#96), eventi a tema (#97) | 12 catene con scelta e conseguenza ritardata |
| C5 previsione | `reachOdds`, `rentExposure` (botPlan), `dangerAlerts`/`bankerAdvice` (intatti) | intervalli a 1 e 3 giri, deficit, scadenze certe, fattori |
| C6 piani bot | 5 caratteri × 3 livelli, `buildSafety`, memoria dei rifiuti | piani concorrenti per progetti, catene e obiettivi di tappa |
| C7 scambi | `fairTrade`, `tradeVerdict`, controproposte | fino a 3 alternative con metriche prima/dopo |
| C8 allenamento | `matchLessons` ("Dove ho perso?") | ramo alternativo, confronto con gli stessi campioni, 12 esercizi |
| C9 carriera | XP, livelli, missioni, `playStyle` | 3 percorsi × 6 nodi, unione idempotente |
| C10 sfide | campionato a 8 partite (`league.ts`), missioni | calendario a cicli di 4 settimane, record |
| C11 replay | `analyzeStates`, `analyzeMatch`, `pickMoments` | capitoli, filtri, svolte, confronto mosse, punti di ripristino |
| C12 salvataggi | `parseProgress`, `mergeProgress`, chiavi `sdrogopoli-…` | involucro con versione, copia precedente, recupero, anteprima importazione |
| C13 rete | `seq`, riconnessione in `host.ts`/`guest.ts` | conferme, doppioni, pacchetti mancanti, fotografia pubblica |
| C14-C15 audio | scene lago/montagna/isola, `MOODS`, stereo | tre piani per città, stati musicali a tempo, limite di voci |

## 1. Campagna (C2) — `src/progression/campaign.ts`

18 tappe: 3 capitoli (lago, alpi, venti) da 6. Schema di ogni capitolo:
`<c>-1 → <c>-2 → (<c>-3a | <c>-3b) → <c>-4 → <c>-5 (finale)`; `alpi-1` si sblocca con `lago-5`,
`venti-1` con `alpi-5`. Basta l'obiettivo principale per avanzare; ogni tappa si rigioca.

| Funzione | Firma | Note |
|---|---|---|
| `STAGES` | `readonly StageDef[]` | id stabili, ordine di capitolo |
| `findStage` | `(id: string) => StageDef \| undefined` | |
| `validateCampaign` | `(stages?: readonly StageDef[], spaceIds?: (boardId) => Set<string>) => string[]` | errori: riferimenti, caselle, cicli, tappe irraggiungibili; `[]` = valida |
| `createStageGame` | `(id: StageId, ctx: GameContext, humanName = 'Tu', seed?: number) => GameState` | posto 0 umano, avversari computer, `rules.maxRounds` = limite; lancia `Error` se `ctx` non è la mappa della tappa |
| `StageTracker` | `new StageTracker(def, initial, ctx)`, `.push(prev, next, action)`, `.outcome()` | segue la tappa mossa per mossa (per l'avanzamento in partita) |
| `medalFor` | `(main: boolean, optional: readonly boolean[]) => Medal` | |
| `nextStage` / `isCompleted` / `mergeCampaign` | `(p) => StageId \| null` / `(p, id) => boolean` / `(a, b) => CampaignProgress` | unione idempotente |
| `evaluateStage` | `(def, initial, actions, ctx) => StageOutcome` | rigioca il registro; non modifica nulla |
| `stageViews` | `(p: CampaignProgress) => StageView[]` | stato, medaglia, facoltativi |
| `recordStage` | `(p, outcome, gameKey) => CampaignProgress` | idempotente per `gameKey` (`careerGameKey`) |
| `emptyCampaign` / `parseCampaign` | `() => CampaignProgress` / `(raw: unknown) => CampaignProgress` | lettura tollerante |
| `setCurrentStage` | `(p, id, save?) => CampaignProgress` | per riprendere |

Salva: l'interfaccia, nella chiave `sdrogopoli-campagna` tramite `safeWrite` (C12).
Esempi: [`tests/fixtures/ciclo2/`](../tests/fixtures/ciclo2/) (profilo nuovo, campagna in corso, finita).

## 2. Progetti (C3) — `src/engine/projects.ts`

Regola facoltativa `rules.projects`. Stato in `GameState.projects: Record<id, ProjectState>`.
Azione nuova: `{ type: 'contributeProject', projectId, amount }` (fase `roll` o `endTurn`, giocatore di turno).

**Parte equa (dicembre 2026).** Finché la fase in corso non è rimasta aperta per un giro intero, ognuno può versarne al
massimo la sua parte: obiettivo diviso per chi può versare (in gioco e, se serve, con una via del quartiere). Nuovi campi
facoltativi di `ProjectState`: `opened: [giro, posto]` (dove si è aperta la fase) e `stageSpent` (versato da ciascuno
nella fase). Serve a togliere il vantaggio di chi gioca per primo, che prendeva da solo la fase più conveniente.

**Caricamento a parte.** Progetti e catene stanno in un pezzo separato del gioco (`src/engine/cityRules.ts`), per
restare sotto il limite di peso iniziale. Prima di `createGame` con `rules.projects` o `rules.chains`, e prima di
riprendere una partita salvata con quelle regole, chiamare `await ensureCityRules()` (esportata da `src/engine`).
Senza, `createGame` lancia `Error('ensureCityRules')` e ogni azione risponde `err.notNow`. `session.open()` lo avvia
già da solo per i salvataggi; `usesCityRules(rules)` dice se serve. Con le regole spente non cambia nulla.

| Funzione | Firma |
|---|---|
| `PROJECTS` | `readonly ProjectDef[]` (9: `lago-pontile`, `lago-mercato`, `lago-lungolago`, `alpi-stazione`, `alpi-viadotto`, `alpi-rifugio`, `venti-faro`, `venti-darsena`, `venti-terrazze`) |
| `projectsFor` | `(boardId: string) => ProjectDef[]` |
| `contributionLimit` | `(state, ctx, projectId, player) => number` (0 = non può) |
| `contributionMin` | `(state, projectId, ctx?) => number` (con `ctx` tiene conto della parte equa) |
| `fairShareLeft` | `(state, ctx, projectId, player) => number` quanto può ancora versare nel primo giro della fase (`Infinity` = nessun tetto) |
| `projectView` | `(state) => ProjectState[]` (per i pannelli) |
| `projectRentFactor` | `(state, group) => number` (1 = nessun bonus) |
| `cityOf` | `(ctx) => 'lago' \| 'alpi' \| 'venti' \| null` (dai gruppi del tabellone; editor e mappe vecchie = null: niente progetti) |

Errori dell'azione: `RuleError('err.notNow')` fuori turno, progetto finito o fase sbagliata; `RuleError('err.badAmount')`
sotto il minimo, sopra il limite del turno o oltre i contanti. Esempio:

```ts
const s2 = applyAction(s, { type: 'contributeProject', projectId: 'lago-mercato', amount: 60 }, ctx);
// s2.projects['lago-mercato'].progress === 60, contributors[s.current] === 60
```

## 3. Catene (C4) — `src/engine/chains.ts`

Regola facoltativa `rules.chains`. Stato in `GameState.chains: ChainsState`. Azione nuova:
`{ type: 'chooseChain', chainId, option: 'a' | 'b' }`. Ordine di risoluzione all'inizio di un giro:
conseguenze in scadenza → dividendi dei progetti → evento del quartiere (già esistente).

| Funzione | Firma |
|---|---|
| `CHAINS` | `readonly ChainDef[]` (4 per città) |
| `chainChoices` | `(state, ctx, player) => ChainChoiceView[]` |
| `chainsFor` / `findChain` | `(boardId) => ChainDef[]` / `(id) => ChainDef \| undefined` |
| `chainMaxCost` | `(option) => number` (per gli avvisi di cassa) |

Una catena si offre quando esce la sua carta o il suo evento; va scelta entro la fine del turno di chi la riceve,
altrimenti vale la scelta B (`fallback`). Errori dell'azione: `err.notNow` (nessuna catena in attesa per te),
`err.badChoice` (opzione sconosciuta), `err.noMoney` (la scelta A costa più dei contanti). Chi fallisce perde le catene.

## 4. Previsione (C5) — `src/analysis/forecast.ts`

| Funzione | Firma |
|---|---|
| `forecast` | `(state, ctx, player, opts?: { seed?: number; samples?: number; horizons?: number[] }) => Forecast` |
| `forecastKey` | `(state, player) => string` |
| `isForecastStale` | `(f: Forecast, state) => boolean` |

Costo: p50 0,7 ms, p95 2 ms con 200 campioni (contenitore cloud). Calcolarla quando cambia `forecastKey`, non a ogni fotogramma.

## 5. Piani dei computer (C6) — `src/engine/botPlans.ts`

| Funzione | Firma | Note |
|---|---|---|
| `botPlans` | `(state, ctx, me, budget = 12) => BotPlan[]` | piani ordinati per punteggio, con `reasons` (codici in `testi-ciclo-2.md`) e `abandonCost` |
| `planAction` | `(state, ctx) => Action \| null` | null con regole classiche: la partita classica non cambia |
| `planReserve` | `(state, ctx, me) => number` | riserva di cassa del computer |

`BotProfile.plans = false` spegne i piani (solo per i confronti del laboratorio).

## 6. Alternative di scambio (C7) — `src/analysis/tradeOptions.ts`

`tradeAlternatives(state, ctx, from, { to?, max = 3 }) => TradeAlternative[]`, `isAlternativeStale(alt, state, from) => boolean`.
Ogni alternativa ha metriche prima/dopo per entrambi (contanti, patrimonio, quartieri, affitto atteso) e il giudizio
`fair | unfair` di `tradeVerdict`. Lista vuota se non c'è niente di sensato da proporre.

## 7. Allenamento (C8) — `src/analysis/training.ts`

| Funzione | Firma |
|---|---|
| `branchAt` | `(file: { initial, actions }, move, ctx) => GameState \| null` |
| `compareChoices` | `(state, ctx, choices, { samples = 32, horizon = 6, seed? }) => ChoiceComparison` (`best` solo se il limite inferiore al 90% del vantaggio è sopra zero) |
| `EXERCISES`, `findExercise`, `exerciseStart(def, ctx)` | 12 esercizi, 4 per città |
| `hintFor(def, used)`, `gradeExercise(def, comparison, choice, attempt, hintsUsed)`, `canRetry(prev)` | |

Tempo: 0,35-0,95 s per confronto: farlo dopo la scelta, non mentre si sceglie.

## 8. Specializzazioni (C9) e sfide (C10)

`src/progression/specializations.ts`: `SPEC_NODES` (3 percorsi × 6), `suggestedPath(style)`, `specGameFrom(input)`,
`recordSpecGame(p, key, game) => { specs, rewards }` (idempotente per chiave), `specViews(p)`, `specTotals(p)`,
`mergeSpecs(a, b)`, `parseSpecs(raw)`. Salva l'interfaccia in `sdrogopoli-specializzazioni` con `saveSpecs`.

`src/progression/challenges.ts`: `localDate(now, offsetMinutes)` (il fuso arriva da fuori), `cycleOf(date)`,
`challengeFor(date)`, `createChallengeGame(def, ctx)`, `challengeScore(outcome, worth)`,
`recordChallenge(p, def, result, today) => { progress, rewarded, delta }` (premio solo il giorno della sfida e una volta),
`challengeHistory`, `challengeArchive(today)`, `mergeChallenges`, `parseChallenges`. Chiave `sdrogopoli-sfide`.

## 9. Replay (C11) — `src/analysis/replayIndex.ts`

`new ReplayIndex({ initial, actions }, ctx, every = 30)`: `length`, `stored`, `complete`, `stateAt(i)`, `info(i)`,
`chapters()`, `turningPoints({ player?, types? })`, `compareMove(move, alternative)`.
Indice di una partita intera: p50 83 ms (farlo una volta, all'apertura del replay); salto: p50 1,6 ms, p95 4,4 ms.
`filterMoments(moments, { player?, types? })` in `src/analysis/match.ts` filtra i momenti chiave esistenti.

## 10. Salvataggi sicuri (C12)

`src/progression/safeStore.ts` (nel pacchetto iniziale, nessuna dipendenza):

| Funzione | Firma | Codici |
|---|---|---|
| `safeWrite` | `(store, key, json, { maxVersion? }) => SaveResult` | ok, unchanged, invalid, quota, unavailable, future |
| `safeRead` | `(store, key, { parse, maxVersion?, migrations? }) => LoadResult<T>` | ok, recovered, invalid, unavailable, future |
| `safeRemove` | `(store, key) => SaveCode` | lascia l'ultimo valore valido in `<chiave>~prec` |
| `readText` | `(store, key) => string \| null` | per `prefs.readPref` |
| `migrate` | `(raw, target, steps) => unknown` | un passo per versione |
| `PROTECTED_KEYS`, `CYCLE2_KEYS`, `backupKey` | | |

`prefs.readPref/writePref/removePref` passano già da qui per le chiavi protette (API invariata).
`src/progression/saveBundle.ts`: `loadCampaign/saveCampaign`, `loadSpecs/saveSpecs`, `loadChallenges/saveChallenges`,
`bundleFile(bundle)` (file di profilo esteso, leggibile anche dalle versioni vecchie), `previewImport(mine, text, ops, imported)`
→ `{ summary: ImportSummary, merged, fingerprint }` senza scrivere, `applyImport(store, preview, progressKey, imported)`,
`loadImported(store)`. `ops` per il profilo: `{ parse: parseProgress, merge: mergeProgress, count: p => ({ games, unlocked, title }) }`.

Ordine per importare: leggere il file → `previewImport` → mostrare `summary` → alla conferma `applyImport` → rileggere i dati.

## 11. Continuità online (C13) — `src/net/continuity.ts`

Già collegata in `host.ts` e `guest.ts`, nessun lavoro richiesto all'interfaccia: ogni posto riceve
`publicSnapshot(state, seat)` (niente obiettivi segreti o offerte chiuse altrui, mazzi in ordine alfabetico, niente seme);
l'ospite conferma ogni stato (`ack`), riprova una mossa senza risposta dopo 3 s (fino a 3 volte, poi chiede lo stato),
l'oste scarta le mosse doppie e rimanda lo stato a chi non l'ha confermato da 2,5 s (dentro `checkTimer`, già chiamato ogni secondo).
`versionCheck(host, guest)`: protocollo uguale e, se entrambi la dichiarano, stessa `CONTENT_VERSION`. Versioni prima del ciclo 2
continuano a giocare (non mandano `ack` né `content`).

## 12. Audio (C14-C15) — `src/ui/audioMix.ts` e `audio.ts`

| Funzione | Firma |
|---|---|
| `CITY_PLANES`, `cityPlanes(city)` | tre piani per città: lago acqua/approdi/mercato, alpi valle/treno/stazione, venti onde/darsena/vele |
| `mixFor(city, env)` | `PlaneMix[]` (gain 0-1,6, pan −1…1, lowpass Hz) |
| `musicStateFor(state & { me?, projects? })` | `MusicState` |
| `nextBarTime(now, start, bpm, beatsPerBar = 4)` | secondi |
| `VoiceLimiter`, `SFX_PRIORITY`, `SFX_DURATION`, `duckFor(sfx)`, `BurstGate.forPace(speed, replay)` | |
| `audio.setEnvironment(env)`, `audio.setMusicState(state)`, `audio.setPace(speedFactor, replay)` | |

`AudioEnvironment`: `wind` e `rain` 0-1, `dayPhase` 0-1 (0 e 1 mezzanotte, 0,5 mezzogiorno), `distance` in unità della
scena 3D (8 vicino, 40 lontano), `x`/`z` posizione del centro del tabellone rispetto alla telecamera.
Il cambio di stato musicale avviene sul primo ottavo della battuta successiva; al massimo 12 effetti insieme;
musica e ambiente si abbassano sotto vittoria, ultimo giro, quartiere completato, affitto pesante, martelletto.

**Caricamento a parte.** Scene, ambiente e mix si caricano dopo il primo tocco: `unlock()` chiama `audio.ready()`
(una Promise). Prima che finisca, `setEnvironment`/`setMusicState` memorizzano soltanto e vengono applicati appena il
pezzo arriva; gli effetti brevi suonano subito. Chiavi delle scene e stati d'animo leggeri sono in `src/ui/audioKeys.ts`.

## 13. Matrice finale: obiettivo → file → prove → risultato

| Obiettivo | File principali | Prove | Risultato |
|---|---|---|---|
| C1 | `src/contracts/cycle2.ts`, questo documento, `tests/fixtures/ciclo2/` | `tsc` | contratti e dati di prova |
| C2 | `src/progression/campaign.ts`, `campaignStages.ts`, `scripts/campagna.ts` | `campagna.test.ts` (26) | 18 tappe valide, tutte completabili (registri in `registri-campagna.json`) |
| C3 | `src/engine/projects.ts`, `cityLayer.ts`, `rules.ts` | `progetti-catene.test.ts` | 9 progetti, azione annullabile |
| C4 | `src/engine/chains.ts`, `cityCheck.ts` | `progetti-catene.test.ts` | 12 catene, conseguenze ritardate |
| C5 | `src/analysis/forecast.ts`, `scripts/previsione.ts` | `previsione.test.ts` | 72-82% dei valori reali dentro la banda 10-90 |
| C6 | `src/engine/botPlans.ts`, `bot.ts`, `scripts/lib/laboratorio.ts` | `invarianti-ciclo2.test.ts`, laboratorio | vedi `bilanciamento-ciclo-2.md` |
| C7 | `src/analysis/tradeOptions.ts` | `scambi-alternative.test.ts` | fino a 3 alternative con metriche |
| C8 | `src/analysis/training.ts` | `allenamento.test.ts` | 12 esercizi, 9 con scelta migliore netta |
| C9-C10 | `specializations.ts`, `challenges.ts` | `carriera-sfide.test.ts` | unione idempotente, premi una volta |
| C11 | `src/analysis/replayIndex.ts`, `match.ts` | `replay-avanzato.test.ts` | stati conservati = mosse/30 |
| C12 | `safeStore.ts`, `saveBundle.ts`, `prefs.ts` | `salvataggi.test.ts` (20) | spazio pieno, scritture rotte, versioni future, import ripetuto |
| C13 | `src/net/continuity.ts`, `host.ts`, `guest.ts`, `transport.ts` | `continuita.test.ts` (10), `net.test.ts` | partita intera con 8% perse, 6% doppie, 6% in ritardo: stati uguali |
| C14-C15 | `audioMix.ts`, `audioScenes.ts`, `ambient.ts`, `audio.ts` | `audio-citta.test.ts` (12), `audio.test.ts` | zero nodi e timer dopo 20 cambi di scena |
| C16 | `scripts/laboratorio.ts`, `scripts/lib/laboratorio.ts` | `npm run laboratorio` | `laboratorio-ciclo-2.md` |
| C17 | `src/analysis/invariants.ts`, `scripts/impronte.ts`, `scripts/prestazioni.ts` | `invarianti-ciclo2.test.ts` | partite classiche identiche a main; `prestazioni-ciclo-2.md` |
| C18 | `docs/*-ciclo-2.md` | | questo documento |
