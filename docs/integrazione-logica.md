# Integrazione della logica (ramo `ia/strategia-carriera-audio`)

Il gioco integra strategia dei computer, carriera, dati per grafici e replay e audio.

Regole comuni:
- Nessuna firma esistente è cambiata: ci sono solo funzioni nuove e parametri facoltativi.
- Nessun nuovo elemento HTML, CSS, testo visibile o file in `src/i18n/`: le chiavi di traduzione
  da aggiungere (IT, EN, ES) sono elencate in fondo.
- Il motore resta senza DOM, audio, orologio e archiviazione. Le funzioni accettano qualunque
  `boardId` e qualunque numero di caselle.
- Nessuna nuova dipendenza, nessun cambio a protocollo online, pubblicazione o versione dell'app.

---

## 1. Computer e trattative

### Cosa è cambiato da solo (niente da collegare)
`chooseBotAction(state, ctx)` (`src/engine/bot.ts`) ha la stessa firma e ora:
- **prudente**: tiene una riserva pari all'80% dell'affitto più alto degli avversari e a 1,5 volte
  gli affitti attesi nei prossimi 3 turni; all'asta non scende sotto quella riserva;
- **costruttore**: non compra vie sparse se poi non può portare il suo quartiere a 3 case; costruisce
  prima fino a 3 case per quartiere, poi dove la casa rende di più per foulbuck speso;
- **collezionista**: compra volentieri nei quartieri ancora liberi o già avviati, meno in quelli di altri;
  all'asta paga il 15% in più per un quartiere che può ancora chiudere;
- **mercante**: se i soldi non bastano offre una via sparsa più la differenza; risponde a un'offerta
  mista bassa con una controproposta che chiede la differenza;
- **equilibrato**: costruisce dove la casa aggiunge più affitto (prima il confronto era sbagliato);
- tutti (non facile): bloccano solo l'avversario che possiede tutte le altre vie, mai il compagno di
  squadra; lasciano all'asta la via che chiude il quartiere del compagno e non gli alzano il prezzo;
  gli passano quella via a prezzo di costo; propongono lo scambio reciproco solo se il quartiere che
  ottengono rende almeno quanto quello che cedono; comprano l'ultima via solo se poi resta almeno una
  casa per via da costruire.
- Una proposta respinta non si ripete per `REJECT_MEMORY_ROUNDS` (3) giri, salvo offrire più del 10%
  (campo facoltativo `state.rejectedTrades`, scritto dal motore in `rejectTrade`; si salva con lo stato).
- Usano solo dati pubblici: mai buste dell'asta segreta, carte da pescare o dadi futuri.
  `MAX_COUNTERS` resta 2. Stesso stato = stessa scelta.

### Motivazioni per i fumetti e le reazioni
```ts
import { explainBotAction, reactionReasons, REASON_CODES, BIG_RENT, type BotReason } from '../engine';
```
| Funzione | Input | Output |
|---|---|---|
| `explainBotAction(stateBefore, action, ctx)` | stato **prima** dell'azione del computer e l'azione scelta | `BotReason[]` (perché lo fa). Sempre `[]` per `bid`, `secretBid`, `pass` e durante l'asta: non svela la strategia |
| `reactionReasons(before, after, action, ctx)` | stato prima e dopo **qualunque** azione | `BotReason[]` (cosa è successo, a chi) |

`BotReason = { code, player, other?, group?, spaceId?, amount? }`. Codici: `groupCompleted`,
`completesGroup`, `blocksRival`, `rivalry` (qualcuno ha preso la via che mancava a `player`),
`tradeProposed`, `tradeAccepted`, `tradeRejected` (`player` = chi aveva proposto), `counterOffer`,
`protectsCash`, `buildPlan`, `helpsTeammate`, `bigRent` (≥ `BIG_RENT` = 150), `overtaken`,
`auctionWon`, `bankrupt`, `victory`.

Esempio reale (da `tests/bot-strategia.test.ts`):
```ts
explainBotAction(s, { type: 'buy' }, ctx)
// [{ code: 'completesGroup', player: 0, group: 'borgo', spaceId: 'borgo-3' }]
reactionReasons(s, after, { type: 'rejectTrade' }, ctx)
// [{ code: 'tradeRejected', player: 0, other: 1 }]
```
In main.ts, afterMove usa reactionReasons ed explainBotAction per le battute dei computer fuori dalle aste.

### Strumenti di valutazione (pubblici)
`import { reachOdds, groupProspect, rivalThreats, teammateNeeding, rentExposure, developmentBudget } from '../engine'`
- `rivalThreats(state, ctx, me)` → avversari a cui manca una via: `{ player, group, spaceId, holder, odds, rentAtStake }`
  (utile per un avviso "Bruno sta per chiudere il Borgo").
- `rentExposure(state, ctx, me)` → `{ expected, max }` affitti a rischio nei prossimi 3 turni.

---

## 2. Carriera, missioni settimanali e premi

Moduli puri in `src/progression/`: `career.ts`, `weekly.ts`, `cosmetics.ts`.

### Cosa succede da solo
`updateProfile(profile, a, presetId, boardId, now)` (`src/ui/achievements.ts`), già chiamata da
`checkGoals` in `main.ts`, ora registra anche la carriera in `profile.career` (campo facoltativo).
Nuovo sesto parametro facoltativo: `{ spectator?, replay?, offsetMinutes? }`.
- Niente XP a computer, spettatori, replay e partite non finite.
- Ogni partita ha una chiave (`careerGameKey`): riaprire lo stesso salvataggio o il riepilogo non dà
  altri XP. I contatori sono per dispositivo e l'unione prende il massimo: reimportare lo stesso
  profilo non raddoppia nulla, importare quello di un altro dispositivo somma.
- `parseProgress` (prefs.ts) legge la carriera; `mergeProgress` (profile.ts) la unisce; i file
  `.folle-profilo` e `.sdrogo-profilo` di prima si leggono come sempre (carriera assente).
- I vecchi contatori del profilo (`games`, `wins`…) e i 40 traguardi non cambiano significato.

### XP e livelli (soglie)
| Voce | XP |
|---|---|
| Partita conclusa | 40 |
| Vittoria (anche della squadra) | +60 |
| Ogni quartiere completo a fine partita (max 4) | +15 |
| Ogni 100 di affitti incassati (max 40 XP) | +2 |
| Ogni casa costruita (max 20 XP) | +1 |
| Partita di meno di 5 giri | metà |
| Missione settimanale completata | 80-150 (vedi sotto) |

Livello L richiede `50 × L × (L − 1)` XP: 2 = 100, 3 = 300, 4 = 600, 5 = 1000… massimo 50.

### Missioni settimanali
Settimana ISO nell'ora locale (lunedì 00:00), tre missioni scelte dalla settimana stessa (uguali su
ogni dispositivo, anche offline). Cambio di settimana e d'anno gestiti (es. 1° gennaio 2027 = 2026-W53).

| id | Obiettivo | XP |
|---|---|---|
| `partite-2` | concludere 2 partite | 100 |
| `vittoria-1` | vincere 1 partita | 150 |
| `quartiere-1` | completare 1 quartiere | 100 |
| `affitti-1500` | incassare 1500 di affitti | 120 |
| `case-10` | costruire 10 case | 120 |
| `scambi-2` | concludere 2 scambi | 100 |
| `acquisti-8` | comprare 8 proprietà | 100 |
| `doppi-5` | fare 5 doppi | 80 |
| `patrimonio-3000` | finire una partita con almeno 3000 | 120 |

### Funzioni per la schermata
```ts
import { careerSummary } from '../progression/career';
import { weekId, weeklyView } from '../progression/weekly';
import { COSMETICS, cosmeticKind } from '../progression/cosmetics';
const p = loadProgress().profile;
careerSummary(p.career)
// { level: 3, xp: 340, into: 40, span: 300, missions: 2, fullWeeks: 0,
//   maps: { lago: { games: 4, wins: 1, bestWorth: 3120, rentReceived: 2900, groups: 3, built: 14 } },
//   rewards: ['acc-cappello-paglia', 'abito-elegante'] }
weeklyView(p.career?.weekly, weekId(new Date(), -new Date().getTimezoneOffset()))
// [{ id: 'case-10', target: 10, xp: 120, value: 4, done: false }, …] (sempre 3)
p.career?.last // { key, gain: { counted, xp, levelBefore, levelAfter, missions, rewards } }
```
La carriera è nel pannello dei traguardi. Il riepilogo indica XP e livello.

### Catalogo dei premi estetici (id stabili, solo aspetto)
| id | tipo | come si ottiene |
|---|---|---|
| `acc-cappello-paglia` | accessorio | livello 2 |
| `abito-elegante` | abito | livello 3 |
| `acc-sciarpa` | accessorio | livello 5 |
| `abito-marinaio` | abito | livello 6 |
| `acc-occhiali-sole` | accessorio | livello 8 |
| `abito-alpino` | abito | livello 9 |
| `trofeo-livello-10` | trofeo | livello 10 |
| `acc-ombrello` | accessorio | livello 11 |
| `abito-festa` | abito | livello 12 |
| `abito-oro` | abito | livello 20 |
| `acc-corona` | accessorio | livello 25 |
| `trofeo-livello-30` | trofeo | livello 30 |
| `trofeo-settimana-1` / `-5` | trofeo | 1 / 5 settimane con tutte e tre le missioni |
| `distintivo-missioni-3` / `-10` / `-30` | distintivo | missioni settimanali completate |
| `distintivo-mappa-<boardId>` | distintivo | 10 partite concluse su quella mappa (qualunque id) |

Gli abiti e gli accessori si scelgono nel guardaroba 3D e si salvano in Appearance.

---

## 3. Dati per grafici e replay automatico

```ts
import { analyzeMatch, analyzeStates, pickMoments, MAX_MOMENTS } from '../analysis/match';
```
| Funzione | Input | Output |
|---|---|---|
| `analyzeMatch(file, ctx, opts?)` | `{ initial, actions }` (un `SaveFile`, es. `session.toFile()`) | `MatchAnalysis`; rigioca il registro senza tenere tutti gli stati |
| `analyzeStates(states, actions, ctx, opts?)` | stati già pronti di `replayStates(file, ctx)` | stesso risultato, senza rigiocare |

`MatchAnalysis = { players, series, moments, moves, complete }`
- `series[]`: un punto per giro, più stato iniziale e finale: `{ round, state, cash[], worth[] }`
  (`state` = indice dello stato: 0 iniziale, n dopo la mossa n−1; 0 per chi è fallito).
- `moments[]` (al massimo 5, in ordine di mossa): `{ move, round, type, players, spaceId?, group?, amount?, score }`.
  `move` è l'indice nel registro: lo stato da mostrare è `states[move + 1]`.
  Tipi: `bigRent` (affitto ≥ 200: `players = [chi paga, chi incassa]`), `overtake` (dal giro 3:
  `[nuovo primo, ex primo]`), `groupCompleted`, `auctionWon` (con `amount` pagato), `bankrupt`
  (`[fallito, creditore]`), `victory` (sempre presente se la partita è finita).
- Niente doppioni (stesso tipo, giocatori e casella: resta il più importante; i sorpassi tra le
  stesse due persone una volta sola); a parità d'importanza vince il più vecchio.
- `complete: false` se il registro si interrompe (salvataggi vecchi o rovinati): si usa quello che c'è.
- Nessuna modifica agli stati, nessun dado nuovo, nessun premio.

La mappa patrimoniale offre entrambe le serie. Il replay usa gli indici dei momenti decisivi.

---

## 4. Audio ambientale e musica dinamica

```ts
import { audio } from './audio';
import { moodForState, sceneKeyFor } from './sounds';
```
| Chiamata | Quando | Note |
|---|---|---|
| `audio.setScene(boardId)` | all'inizio di ogni partita (o cambio mappa) | accetta l'id del tabellone o una chiave audio; sconosciuto → `base`; si può chiamare prima del primo tocco: parte allo sblocco |
| `audio.setMood(moodForState(state))` | dopo ogni azione applicata | `explore`, `auction`, `tension` (debito o ultimi 2 giri), `victory`; dissolvenza di 1,2 s; stessa atmosfera = niente |
| `audio.play(sfx, { x, z })` | eventi della vista 3D | secondo argomento facoltativo: posizione rispetto alla telecamera (x a destra, z avanti, unità della scena); pan e volume da `spatialParams` |
| `audio.stopScene()` | fine partita → menu, nuova partita, uscita dall'online | spegne il paesaggio e torna a `explore`; nessun nodo resta attaccato |

- Chiavi audio: `lago`, `montagna` (alpi, valle), `isola` (venti), `venezia` (remi e canali, campanile),
  `metropoli` (treni sospesi, segnali, droni), `riviera` (risacca, gabbiani, chitarra), `borgo`
  (mercato, fabbro, liuto), `natale` (campanelli, passi sulla neve, carillon), `base`.
  Tabella in `BOARD_SCENES` (`src/ui/audioScenes.ts`): per una mappa nuova basta passare la sua chiave.
- Il paesaggio segue l'interruttore e il volume della **musica** (`AMBIENT_LEVEL` = 0,9 del volume musica).
- Volumi, silenzioso, primo gesto (`audio.unlock()` nel gestore di clic, già presente), sospensione in
  secondo piano e ripresa sono gestiti in `audio.ts`. Senza Web Audio tutto resta silenzioso.
- Nessun import di Three.js nell'audio: la posizione arriva come numeri.

La musica e i suoni seguono la mappa, la fase e la posizione rispetto alla camera. Le mappe giocabili restano lago, alpi e venti.

---

## Traduzioni IT, EN, ES

Le chiavi career e cosmetic sono usate dal pannello dei traguardi e dal guardaroba. Le battute usano say e quip. I nuovi comandi sono nel gruppo tools.

## Bilanciamento (simulazioni a semi fissi, prima → dopo)
Vedi `STATO.md` (12 dic 2026) e `docs/livelli-computer.md`.
