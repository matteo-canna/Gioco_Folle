# Guida per Codex: collegare il ciclo 3 all'interfaccia

La logica del ciclo 3 è sul ramo `ia/logica-ciclo-3` (PR #104). Il gioco non la mostra ancora: questa guida dice,
passo per passo, cosa chiamare e in che ordine. Firme complete: [`contratti-ciclo-3.md`](contratti-ciclo-3.md).
Testi da copiare in `it.ts`, `en.ts` e `es.ts`: [`testi-ciclo-3.md`](testi-ciclo-3.md). Ogni passo si può fare e
unire da solo; l'ordine consigliato è quello qui sotto.

## 0. Regole che valgono per tutti i passi

1. **Peso iniziale.** Nessun modulo nuovo del ciclo 3 è nel pacchetto iniziale, salvo le piccole aggiunte a
   `host.ts`, `guest.ts`, `chat.ts` e `continuity.ts` (già importati). Caricare con `import()` quando serve:
   `engine/beats`, `engine/pace`, `analysis/engineClient`, `ui/haptics`, `net/profileTransfer`,
   `progression/resume`. `uiSounds.ts` lo carica già `audio.ready()`. Controllare `npm run build && npm run peso`.
2. **Partita classica intatta.** Il bonus di posto raddoppiato (`seatBonusFor`) vale solo con i progetti;
   `npm run impronte` non cambia. Nessun pannello nuovo deve comparire in una partita classica.
3. **Velocità e movimento ridotto.** Le durate vengono da `paceStep`: non scrivere tempi a mano nelle animazioni.
4. **Stati di prova.** Per le schermate nuove usare `loadFixture(page, nome)` da `e2e/stati.ts` (25 stati, elenco
   in `tests/fixtures/ciclo3/elenco.md`) invece di giocare passi a caso.

## 1. La mossa raccontata: battute e ritmo (L2–L3)

```ts
const [{ describeStep, BeatDeduper }, { paceStep, thinkTime }] = await Promise.all([import('../engine/beats'), import('../engine/pace')]);
const dedup = new BeatDeduper();
// dopo ogni mossa (locale, online, replay): step = indice della mossa nel registro (session.actions.length)
const beats = dedup.fresh(describeStep(prev, next, action, ctx, { step }));
const pace = paceStep(beats, { speed, reducedMotion, onlyBots, replay }, thinkMs);
for (const p of pace.beats) if (!p.skipped) setTimeout(() => play(p.beat, p.ms), p.at);
// telecamera: pace.focus (la battuta più importante, o null)
```

- Prima della mossa di un computer: `await sleep(thinkTime(state, action, opts, ctx))` (0 nei replay).
- "Annulla": `dedup.rewind(numero della mossa a cui si torna)`.
- Online da spettatore l'azione può mancare: `describeStep(prev, next, null, ctx, { step: msg.n })`.
- I soldi delle animazioni: `beatsMoney(beats, n)` è uguale a `moneyChanges(prev, next)`; i momenti forti
  `beatsMoments(beats)` uguali a `bigMoments`. Si può passare da uno all'altro senza cambiare gli avvisi.

## 2. Motore in background (L4)

```ts
const { createEngineClient } = await import('../analysis/engineClient');
const engine = createEngineClient();
```

Sostituire nella pagina le chiamate dirette: `chooseBotAction` → `engine.botAction(state, ctx, { key: 'mossa' })`,
`forecast` → `engine.forecast(..., { key: 'previsione' })`, `compareChoices`, `tradeAlternatives`, apertura del
replay → `engine.replayIndex(file, ctx)`. Ignorare gli errori con codice `superseded` (una richiesta più nuova ha
preso il posto). `engine.dispose()` uscendo dalla partita. Misure in `docs/prestazioni-telefono.md`.

## 3. Suoni e vibrazioni (L5–L6)

- Battute: `audio.playBeat(beat, where?)` all'istante `p.at` di `paceStep` (il filtro contro le raffiche lo fa
  l'audio secondo `audio.setPace`, già chiamato dalle impostazioni).
- Interfaccia: `audio.cue('tap')` sui pulsanti principali, `panelOpen`/`panelClose` per pannelli e finestre,
  `diceStop` alla fine dell'animazione dei dadi.
- Vibrazioni: `const { Haptics, isPhoneDevice } = await import('./haptics'); const haptics = new Haptics();` poi
  `haptics.forBeat(beat, mySeat)` per ogni battuta (mySeat = posto del telefono o di chi usa lo schermo; null per
  chi guarda). Impostazione "Vibrazioni" visibile solo se `haptics.supported`; `haptics.setEnabled(on)`.

## 4. Telefoni: vista privata (L7)

- Sul telefono (`GuestRoom`): `room.onPrivate = (view) => render()`, e `room.priv` ha soldi, caselle, obiettivo
  segreto, carte, prestito, previsione, catene, scambio, idee di scambio, consiglio e offerta chiusa del proprio posto.
- Sull'oste: `room.privateExtras = (state, seat) => ({ advice: bankerAdvice(...)?.what, forecast: cache.get(seat) })`;
  quando la previsione calcolata dal motore arriva, `room.refreshPrivate(seat)`.
- Sullo schermo grande: non mostrare i campi di `screenHides(state, phoneSeats)` per i posti con telefono (scrivere
  "Sul telefono di {name}").

## 5. Ripresa (L8)

```ts
const { ResumeWriter, attachLifecycle, localRecord, readResume, resumePoint, clearResume } = await import('../progression/resume');
const writer = new ResumeWriter(localStorage);
attachLifecycle(writer, window, document);
// dopo ogni mossa
writer.push(localRecord(kind, boardId, session.initial, session.actions, session.state, Date.now(), { stageId, exerciseId }));
// a fine partita
writer.clear();
// all'avvio
const r = readResume(localStorage, ctx); // r.data, r.code === 'recovered' → avviso resume.recovered
```

Tavolo con telefoni e online: `tableRecord(kind, code, room.snapshot(), Date.now(), { initial, actions })` al posto
di `writeSession(HOST_TABLE, …)` in `onTableChange`; alla riapertura `room.restore(tableSnapshot(record))`. Il
messaggio "Riprendi" usa `resumePoint(state, ctx)` (testi `resume.point.*`).

## 6. Profilo su un altro dispositivo (L9)

Pulsante nel profilo: genera `transferCode()`, mostra il QR di `transferLink(location.href, code)` (come
`phones.ts`), apre `new ProfileSender(new TrysteroTransport(code), JSON.stringify(bundleFile(bundle)), { rules:
loadMyRules() })`. All'avvio, se `parseTransferHash(location.hash)` dà un codice, aprire la finestra di chi riceve
con `new ProfileReceiver(...)`. Mostrare `status.code` con i testi `transfer.*` e `status.summary.adds` nell'anteprima;
pulsanti "Conferma" (`confirm()`) e "Annulla" (`decline()`); `close()` chiudendo la finestra. Dopo `applied`
ricaricare profilo, campagna e regole salvate.

## 7. Rete (L10)

- `GuestRoom.say(id)` restituisce false se bisogna aspettare: mostrare `net.slowDown` (`onSlowDown(ms)`).
- Chiusura per versione: se `closedVerdict` è `guestOld` mostrare `net.oldVersion` con un pulsante "Ricarica";
  `hostOld` → `net.hostOldVersion`.

## 8. Regole facoltative contro il vantaggio del primo posto (L11)

Con i progetti il posto 0 vince di più (28% invece del 25% a 4 giocatori). Si tiene una sola correzione: il bonus
di posto raddoppia quando i progetti sono accesi. Nella preparazione della partita (`setup.ts` righe ~746 e ~1083, e `main.ts` ~190 per la partita online) sostituire il bonus
di sempre con:

```ts
import { seatBonusFor } from './engine/projects'; // già nel chunk delle regole di città
seatBonus: bonusOn ? seatBonusFor(rules, SEAT_BONUS) : 0
```

Nessuna opzione nuova da mostrare: il riepilogo delle regole può dire "Bonus di posto raddoppiato con i progetti"
(testo `rules.seatBonusCity` in `testi-ciclo-3.md`). Misure e prove scartate in
[`bilanciamento-ciclo-3.md`](bilanciamento-ciclo-3.md).

## Matrice degli obiettivi

| Obiettivo | File | Prove | Risultato |
|---|---|---|---|
| L1 contratti | `src/contracts/cycle3.ts`, `docs/contratti-ciclo-3.md` | `tsc` | firme finali, cambi elencati |
| L2 battute | `src/engine/beats.ts`, `src/engine/moments.ts` | `tests/battute.test.ts` | 300 registri: soldi, piatto, proprietà, momenti e id tornano |
| L3 ritmo | `src/engine/pace.ts` | `tests/ritmo.test.ts` | mossa media 2,8–4,0 s con una persona, 1,6–2,2 s solo computer |
| L4 motore in background | `src/analysis/engineWorker.ts`, `engineClient.ts`, `engineTasks.ts` | `tests/motore-background.test.ts`, `npm run prestazioni:telefono` | risultati identici; nessun blocco oltre 50 ms a CPU ÷6 col Worker |
| L5 suoni | `src/ui/uiSounds.ts`, `src/ui/audio.ts` | `tests/suoni-interfaccia.test.ts` | 16 suoni, stesso picco, filtro raffiche |
| L6 vibrazioni | `src/ui/haptics.ts` | `tests/vibrazioni.test.ts` | una ogni 300 ms, spente sui computer |
| L7 vista privata | `src/net/privateView.ts`, `host.ts`, `guest.ts`, `protocol.ts` | `tests/vista-privata.test.ts` | 50 partite con 3 telefoni: nessuna fuga |
| L8 ripresa | `src/progression/resume.ts`, `safeStore.ts` | `tests/ripresa.test.ts` | ripresa esatta in 8 fasi per 5 tipi di partita |
| L9 profilo con QR | `src/net/profileTransfer.ts` | `tests/trasferimento-profilo.test.ts` | doppia conferma, idempotente |
| L10 rete | `chat.ts`, `continuity.ts`, `host.ts`, `guest.ts` | `tests/rete-ciclo3.test.ts` | 4 ospiti, perdite e ritardi, oste e ospite che ricaricano |
| L11 primo posto | `src/engine/projects.ts`, `scripts/primo-posto.ts` | `npm run primo-posto` | vedi `bilanciamento-ciclo-3.md` |
| L12 stati di prova | `scripts/lib/stati.ts`, `tests/fixtures/ciclo3/`, `e2e/stati.ts` | `tests/stati.test.ts`, `e2e/stati.spec.ts` | 25 stati riproducibili |
| L13 invarianti e misure | `src/analysis/invariants.ts`, `scripts/lib/laboratorio.ts`, `scripts/lib/turnoBrowser.ts` | `tests/invarianti-ciclo3.test.ts`, `npm run laboratorio` | battute e vista privata controllate a ogni mossa |
| L14 documenti | questa guida, contratti, testi, bilanciamento | | |

## Controllo finale di ogni PR

`npm test`, `npm run build`, `npm run peso`, `npm run impronte` (deve restare uguale), `npm run e2e`.
