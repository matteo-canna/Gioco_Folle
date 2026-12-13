# Contratti del secondo ciclo (logica per Codex)

Ramo `ia/campagna-simulazione-v2`, base `1e181e3` (PR #99). Tutti i tipi stanno in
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
| `validateCampaign` | `(stages?: readonly StageDef[]) => string[]` | errori: riferimenti, caselle, cicli, tappe irraggiungibili; `[]` = valida |
| `createStageGame` | `(id: StageId, ctx: GameContext, humanName?: string) => GameState` | posto 0 umano, avversari computer, `rules.maxRounds` = limite |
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

| Funzione | Firma |
|---|---|
| `PROJECTS` | `readonly ProjectDef[]` (9: `lago-pontile`, `lago-mercato`, `lago-lungolago`, `alpi-stazione`, `alpi-viadotto`, `alpi-rifugio`, `venti-faro`, `venti-darsena`, `venti-terrazze`) |
| `projectsFor` | `(boardId: string) => ProjectDef[]` |
| `contributionLimit` | `(state, ctx, projectId, player) => number` (0 = non può) |

## 3. Catene (C4) — `src/engine/chains.ts`

Regola facoltativa `rules.chains`. Stato in `GameState.chains: ChainsState`. Azione nuova:
`{ type: 'chooseChain', chainId, option: 'a' | 'b' }`. Ordine di risoluzione all'inizio di un giro:
conseguenze in scadenza → dividendi dei progetti → evento del quartiere (già esistente).

| Funzione | Firma |
|---|---|
| `CHAINS` | `readonly ChainDef[]` (4 per città) |
| `chainChoices` | `(state, ctx, player) => ChainChoiceView[]` |

## 4. Previsione (C5) — `src/analysis/forecast.ts`

| Funzione | Firma |
|---|---|
| `forecast` | `(state, ctx, player, opts?: { seed?: number; samples?: number; horizons?: number[] }) => Forecast` |
| `forecastKey` | `(state, player) => string` |
| `isForecastStale` | `(f: Forecast, state) => boolean` |

## 5-11. Altri moduli

| Obiettivo | File | Funzioni principali |
|---|---|---|
| C6 | `src/engine/botPlans.ts` | `botPlans(state, ctx, me, budget?)`, `planAction(state, ctx)` |
| C7 | `src/analysis/tradeOptions.ts` | `tradeAlternatives(state, ctx, from, opts?)`, `isAlternativeStale(alt, state)` |
| C8 | `src/analysis/training.ts` | `compareChoices`, `branchAt`, `EXERCISES`, `exerciseStart`, `gradeExercise`, `hintFor` |
| C9 | `src/progression/specializations.ts` | `SPEC_NODES`, `specGameFrom`, `recordSpecGame`, `specViews`, `mergeSpecs`, `parseSpecs` |
| C10 | `src/progression/challenges.ts` | `localDate`, `cycleOf`, `challengeFor`, `recordChallenge`, `parseChallenges` |
| C11 | `src/analysis/replayIndex.ts` + `match.ts` | `ReplayIndex`, `matchChapters`, `filterMoments`, `turningPoints`, `compareMove` |
| C12 | `src/progression/safeStore.ts` | `safeWrite`, `safeRead`, `previewImport`, `PROTECTED_KEYS` |
| C13 | `src/net/continuity.ts` | `SeqWindow`, `publicSnapshot`, `versionCheck` |
| C14-15 | `src/ui/audioMix.ts` | `cityPlanes`, `mixFor`, `musicStateFor`, `nextBarTime`, `VoiceLimiter`, `burstGate` |

Le firme definitive, gli esempi e gli scenari di errore arrivano con le consegne successive (C5, C11, finale).
