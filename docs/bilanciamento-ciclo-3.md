# Bilanciamento del ciclo 3 (L11): il vantaggio del primo posto

Domanda: con le regole di città (progetti e catene) chi gioca per primo vince più spesso? Se sì, quale correzione
lo riporta come nella partita classica senza peggiorare il resto?

## Metodo

- `npm run primo-posto -- --semi 400 --giocatori 4,3` (`scripts/primo-posto.ts`): partite tra computer con semi fissi,
  400 semi × 3 città (Lago, Alpi, Venti) = **1200 partite per riga**, profili dei computer a rotazione (gli stessi
  del laboratorio), massimo 150 giri.
- Si conta la quota di vittorie del posto 0 (atteso: 25% a 4 giocatori, 33,3% a 3) e, per controllo, giri
  (media/massimo), fallimenti, varietà dei vincitori, versamenti nei progetti e partite senza vincitore.
- Rumore: circa ±1,3 punti per riga (stesse 1200 partite per tutte le varianti, quindi i confronti tra righe sono
  più stabili di così). Il ciclo 2 aveva misurato 28,0% a 4 giocatori: questa misura lo riproduce.

## Risultati — 4 giocatori

| Variante | Posto 0 | Vittorie per posto | Giri media/max | Note |
|---|---|---|---|---|
| Classica | **24,6%** | 295 / 298 / 313 / 292 | 44 / 82 | 3,00 fallimenti, varietà 15,8 |
| Città (progetti + catene) | **28,0%** | 336 / 277 / 300 / 285 | 43 / 74 | varietà 17,7, 9,8 versamenti |
| Città + bonus di posto Ƒ45 | 26,0% | 311 / 283 / 312 / 289 | — | 5 partite senza vincitore |
| **Città + bonus di posto Ƒ60 (tenuto)** | **25,1%** | 300 / 281 / 316 / 300 | 42 / 73 | 9,7 versamenti |
| Città + dividendi dal giro 3 | 27,3% | — | — | |
| Città + parte equa per 2 giri | 28,2% | — | — | nessun effetto |
| Città + dividendi giro 3 + equa 2 giri | 27,5% | — | — | |
| Città + bonus Ƒ60 + dividendi giro 3 | 25,1% | — | — | |

## Risultati — 3 giocatori

| Variante | Posto 0 | Vittorie per posto | Giri media/max | Note |
|---|---|---|---|---|
| Classica | **31,3%** | 374 / 375 / 446 | 47 / 82 | 1,99 fallimenti |
| Città | **32,9%** | 394 / 392 / 410 | 44 / 75 | 8,5 versamenti |
| Città + bonus Ƒ45 | 32,1% | 384 / 381 / 432 | — | |
| **Città + bonus Ƒ60 (tenuto)** | **31,6%** | 378 / 370 / 448 | 44 / 73 | |
| Città + dividendi dal giro 3 | 34,5% | — | — | 10 partite senza vincitore |
| Città + parte equa per 2 giri | 32,9% | — | — | nessun effetto |
| Città + dividendi giro 3 + equa 2 giri | 34,5% | — | — | 10 partite senza vincitore |
| Città + bonus Ƒ60 + dividendi giro 3 | 31,8% | — | — | 12 partite senza vincitore |

## Decisione

- **Tenuto:** con i progetti accesi il bonus di posto raddoppia (Ƒ30 → Ƒ60 per ogni posto dopo il primo).
  A 4 giocatori il posto 0 scende da 28,0% a 25,1% (−2,9 punti, oltre il rumore), a 3 da 32,9% a 31,6%; l'effetto
  cresce con la dose (Ƒ45 → 26,0%, Ƒ60 → 25,1%). Durata, fallimenti e versamenti nei progetti restano uguali.
  Codice: `seatBonusFor(rules, base)` e `CITY_SEAT_BONUS_FACTOR` in `src/engine/projects.ts`. Non è una regola
  nuova di `GameRules`: lo applica la preparazione della partita (lo collega Codex, vedi
  `guida-codex-ciclo-3.md` §8). Senza progetti non cambia nulla e `npm run impronte` resta uguale.
- **Scartati:** ritardare i dividendi dei progetti (peggio a 3 giocatori e più partite senza vincitore), la parte
  equa estesa a 2 giri (nessun effetto misurabile) e le combinazioni. Il codice di queste prove è nel commit
  `0be5769` (regole `projectDividendFrom` e `projectFairRounds`), tolto subito dopo: per rifarle basta partire da lì.

## Limiti

- Misure fatte con i computer: le persone giocano diversamente, e la quota del posto 0 dipende anche da quanto
  i computer versano nei progetti.
- Le prove si fermano a 3 e 4 giocatori (le partite più comuni); a 2 e da 5 in su non sono state misurate.
