# Compatibilità del ciclo 2

## Partite classiche identiche

Con le opzioni nuove spente (progetti, catene, campagna, sfide) il motore dà esattamente le stesse partite di main
prima del ciclo 2. Controllo: `npm run impronte` gioca 10 partite tra computer (Lago, Passo Alpino, Isola dei Venti,
Città; 2-4 giocatori; con e senza obiettivi segreti, prestiti, aste segrete, edifici speciali) e stampa un'impronta
dello stato finale. Le impronte misurate su `1e181e3` (main) e su questo ramo coincidono; sono salvate in
`tests/fixtures/ciclo2/impronte-classiche.json` e `invarianti-ciclo2.test.ts` le controlla a ogni giro di prove.
(Il 24 dicembre 2026, con l'OK di Matteo, i riferimenti sono stati rimisurati: nel ciclo 5 i computer giocano in modo diverso, le regole no.)

## Peso iniziale

`npm run peso`: circa 47 KB di margine sui 220 000 byte (13 dic 2026). Regole dei progetti e delle catene, parte
pesante dell'audio e le lingue inglese e spagnola (frasi e carte) si caricano dopo l'avvio (`ensureCityRules()`,
`audio.ready()`, `loadLang()`). Qualunque modulo nuovo dell'interfaccia va comunque caricato a parte.

## Salvataggi e chiavi del browser

| Chiave | Contenuto | Novità |
|---|---|---|
| `sdrogopoli-profilo`, `-profili-amici`, `-partita`, `-campionato`, `-regole-salvate` | come prima | copia precedente in `<chiave>~prec`, recupero se la principale è rovinata |
| `sdrogopoli-campagna` | `CampaignProgress` (versione 1) | nuova, protetta |
| `sdrogopoli-specializzazioni` | `SpecProgress` (versione 1) | nuova, protetta |
| `sdrogopoli-sfide` | `ChallengeProgress` (versione 1) | nuova, protetta |
| `sdrogopoli-importati` | impronte dei profili già importati | nuova |

- Le funzioni `readPref`, `writePref`, `removePref` hanno la stessa firma; le altre chiavi funzionano come prima.
- Un dato con `version` più alta di quella che la build conosce non viene letto né sovrascritto (`future`).
- Salvataggi di partita: formato `SaveFile` versione 2 invariato; `GameState.projects` e `GameState.chains` compaiono
  solo con le regole nuove. Una partita salvata con le regole nuove aperta da una versione vecchia si apre, ma i
  progetti e le catene vengono ignorati (le versioni vecchie non conoscono le azioni nuove nel registro: il replay
  si ferma lì).
- `slots.ts` (salvataggi a slot) scrive ancora direttamente nel browser: non è nel perimetro della logica; Codex può
  passarlo a `safeWrite` quando tocca quel file.

## File di profilo

Stesso `kind: 'sdrogopoli-profilo'` e stesso campo `progress`; `version: 2` aggiunge `campaign`, `specs`, `challenges`.
Le versioni vecchie leggono il file (ignorano i campi nuovi); questa versione legge i file vecchi (`profilo-vecchio.json`,
profili dei rilasci #95 e #99 nelle prove). Importare due volte lo stesso file non somma di nuovo le partite.

## Partite online

`PROTOCOL_VERSION` resta 2. Messaggi nuovi `ack` e `resend` e campo `content` nel saluto: le versioni vecchie li ignorano
e continuano a giocare con quelle nuove (senza conferme né rinvii). Differenza visibile: gli ospiti ricevono lo stato
senza seme, con i mazzi in ordine alfabetico e senza i segreti degli altri; le funzioni dell'interfaccia che leggono
lo stato dell'ospite (pannelli, previsione, consigli) non usano quei campi.

## Contenuti

`CONTENT_VERSION = 1`: tappe, progetti, catene, esercizi e sfide hanno id stabili. Cambiare i numeri di una tappa o
di una sfida cambia la chiave di equivalenza dei record (`equivalenceKey`): i record vecchi restano, ma non si
confrontano con quelli nuovi. Gli id delle caselle usati sono quelli reali delle tre mappe (`validateCampaign` lo controlla).
