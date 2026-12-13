# Guida per Codex: collegare il ciclo 2 all'interfaccia

La logica del ciclo 2 è su main (PR #101 e seguenti) ma il gioco non la mostra ancora. Questa guida dice, passo per
passo, cosa chiamare e in che ordine. Firme complete: [`contratti-ciclo-2.md`](contratti-ciclo-2.md). Testi già pronti
da copiare in `it.ts`, `en.ts` e `es.ts`: [`testi-ciclo-2.md`](testi-ciclo-2.md). Ogni passo si può fare e unire da
solo; l'ordine consigliato è quello qui sotto.

## 0. Regole che valgono per tutti i passi

1. **Peso iniziale.** `npm run peso` ha circa 47 KB di margine. Ogni schermata nuova (campagna, allenamento,
   specializzazioni, sfide, replay avanzato) va in un modulo caricato con `import()` quando la si apre, come
   `welcome.ts`. Controllare `npm run build && npm run peso` prima di ogni PR.
2. **Regole della città caricate a parte.** Prima di `createGame` (o `host.start`, `createStageGame`,
   `createChallengeGame`) con `rules.projects` o `rules.chains`:
   ```ts
   import { ensureCityRules, usesCityRules } from '../engine';
   if (usesCityRules(rules)) await ensureCityRules();
   ```
   Senza, `createGame` lancia `Error('ensureCityRules')`. Le partite salvate (`session.open`) e chi entra online
   (`GuestRoom`) le caricano già da soli e poi ridisegnano.
3. **Lingue caricate a parte.** Inglese e spagnolo arrivano dopo l'avvio: `setLang('en')` mostra l'italiano per un
   attimo e poi lancia l'evento `LANG_EVENT` (già ascoltato in `main.ts`), che ridisegna. Se serve aspettare:
   `await loadLang('en')`. Le chiavi nuove vanno in tutte e tre le lingue (`lingua.test.ts` lo controlla).
4. **Partita classica intatta.** Con le opzioni spente non cambia niente: nessun pannello nuovo deve comparire
   se `state.rules.projects`, `state.rules.chains` sono falsi o se non c'è una tappa o una sfida in corso.

## 1. Interruttori nella preparazione (setup.ts)

Nel gruppo di regole "Città" aggiungere due caselle: `rules.projects` (Progetti cittadini) e `rules.chains`
(Catene di conseguenze). Solo per i tabelloni `lago`, `alpi`, `venti` (`cityOf(ctx)` restituisce `null` per gli
altri). Prima di avviare: passo 0.2.

## 2. Pannello dei progetti (in partita)

Dati: `projectView(state)` → per ogni progetto `stage` (0-3), `progress`, `target`, `contributors`, `completed`.
Definizioni (nomi delle fasi, benefici): `findProject(id).phases`.

Per chi è di turno (`state.current`, fase `roll` o `endTurn`, nessuno scambio aperto):

```ts
const max = contributionLimit(state, ctx, id, me); // 0 = non può versare adesso
const min = contributionMin(state, id, ctx);
const fair = fairShareLeft(state, ctx, id, me);    // Infinity = nessun tetto
dispatch({ type: 'contributeProject', projectId: id, amount });
```

- Cursore da `min` a `max`. Se `fair` è finito mostrare il testo `project.fairShare` ("Primo giro della fase: puoi
  versare al massimo Ƒ {amount}"): è la regola nuova contro il vantaggio di chi gioca per primo.
- Motivi del pulsante spento: progetto completato, serve una via del quartiere (`def.requiresGroup`), limite del
  turno (`def.maxPerTurn`) raggiunto, parte equa raggiunta, contanti finiti.
- Righe del registro: `log.project.contribute`, `log.project.phase`, `log.project.dividend`.
- L'azione si annulla come le altre (`isUndoable`).

## 3. Scelte delle catene

`chainChoices(state, ctx, me)` → una riga per opzione di ogni catena in attesa: `now` (subito), `later` e `delay`
(quanto e fra quanti giri), `legal` (false se adesso non se la può permettere), `maxCost`, `fallback` (l'opzione B). Mostrare la scelta come finestra a due pulsanti; se il giocatore
chiude il turno senza scegliere vale l'opzione B (`fallback`). Azione: `{ type: 'chooseChain', chainId, option }`.
Errori possibili: `err.notNow`, `err.badChoice`, `err.noMoney`. Conseguenze in arrivo: `state.chains.scheduled`
(per un piccolo calendario "fra N giri").

## 4. Previsione dei soldi

`forecast(state, ctx, me)` (p95 8 ms su telefono lento simulato). Ricalcolare solo quando cambia
`forecastKey(state, me)`. Mostrare contanti attesi a 1 e 3 giri, fasce (`bands`), importi certi (`certain`) e fattori principali (`factors`).

## 5. Perché il computer fa una mossa

`botPlans(state, ctx, seat)` → piani ordinati con `reasons` (codici `plan.reason.*` in `testi-ciclo-2.md`).
Da mostrare nel fumetto del computer, accanto al consiglio del banchiere già esistente.

## 6. Campagna (schermata nuova, caricata a parte)

```ts
const { value: progress } = loadCampaign(localStorage);
const views = stageViews(progress);               // stato, medaglia, facoltativi di ogni tappa
await ensureCityRules();
const ctx = { board: boardChoice(def.boardId).data, cards };
const state = createStageGame(def.id, ctx, nomeGiocatore, seed);
const tracker = new StageTracker(def, state, ctx);
// a ogni mossa: tracker.push(prev, next, action)
// a fine partita:
const outcome = tracker.outcome();
saveCampaign(localStorage, recordStage(progress, outcome, careerGameKey(finalState, 0)));
```

La tappa si gioca sempre dal posto 0 contro computer. `recordStage` è idempotente: salvare due volte la stessa
partita non dà due medaglie.

## 7. Allenamento

`EXERCISES` (12, 4 per città) → `exerciseStart(def, ctx)` dà lo stato di partenza; il giocatore sceglie tra
`def.choices`; dopo la scelta `compareChoices(state, ctx, def.choices)` (0,4-1 s: mostrare un "sto calcolando") e
`gradeExercise(...)`. Suggerimenti: `hintFor(def, usati)`.

## 8. Specializzazioni e sfide

- Specializzazioni: a fine partita `recordSpecGame(loadSpecs(localStorage).value, careerGameKey(state, seat),
  specGameFrom(...))` → `saveSpecs`. Albero: `specViews(p)`, percorso consigliato `suggestedPath(profile.style)`.
- Sfide (a cicli di 4 settimane): `const today = localDate(new Date(), -new Date().getTimezoneOffset())`,
  `challengeFor(today)`, `createChallengeGame(def, ctx)`, a fine partita `recordChallenge(p, def, result, today)` →
  `saveChallenges`. Matteo gioca poco da solo: tenerle in un angolo, non nella schermata principale.

## 9. Replay avanzato

Aprire il replay con `await ReplayIndex.build({ initial, actions }, ctx)` invece di `new ReplayIndex(...)`: stesso
risultato, ma lascia respirare la pagina (su un telefono lento una partita lunga chiede fino a 0,8 s). Poi
`stateAt(i)`, `chapters()`, `turningPoints({ player, types })`, `compareMove(move, alternativa)`.

## 10. Importare un profilo

Leggere il file → `previewImport(mine, text, ops, imported)` → mostrare `summary` (cosa si aggiunge) → alla conferma
`applyImport(localStorage, preview, progressKey, imported)` → ricaricare i dati. Lo stesso file non si somma due volte.

## 11. Audio della città

Già pronto, basta chiamarlo: `audio.setEnvironment({ wind, rain, dayPhase, distance, x, z })` quando cambia la scena
3D, `audio.setMusicState(musicStateFor({ ...state, me }))` dopo ogni mossa, `audio.setPace(velocità, inReplay)`.
Prima del primo tocco memorizzano soltanto.

## Controllo finale di ogni PR

`npm test`, `npm run build`, `npm run peso`, `npm run e2e`, e una partita vera con progetti e catene accesi su
ciascuna delle tre mappe.
