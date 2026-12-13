# Laboratorio di simulazione del ciclo 2

Generato con `npm run laboratorio -- --semi 100 --piani 30` il 2026-12-13.
Macchina: Intel(R) Xeon(R) Processor @ 2.10GHz (4 core), Node v22.23.5. Tempo totale: 251 s.

Partite tra computer con semi fissi (da 1 a 100) su Lago, Passo Alpino e Isola dei Venti, con 2, 3 e 4 giocatori.
Livelli (facile, normale, difficile) e caratteri (equilibrato, costruttore, collezionista, prudente, mercante) ruotano
con il seme, così ogni configurazione siede in ogni posto. Nessun limite di giri della regola: si gioca fino a un
vincitore, al massimo 150 giri. Dopo ogni mossa si controllano le invarianti di `src/analysis/invariants.ts`.

## Regole classiche (900 partite)

| Misura | Valore |
|---|---|
| Partite | 900 |
| Finite con un vincitore | 896 |
| Senza vincitore entro 150 giri (obiettivo irraggiungibile) | 4 |
| Durata in giri: mediana / 95° percentile | 47 / 85 |
| Tempo di calcolo per partita: mediana / 95° (ms) | 93.0 / 206.6 |
| Scambi per partita | 2.4 |
| Aste per partita | 8.6 |
| Fallimenti per partita | 2.0 |
| Tipi di mossa usati per partita (varietà) | 15.4 |
| Anomalie (mosse rifiutate, invarianti, pagamenti, blocchi) | 0 |

| Giocatori | Vittorie per posto | Quota del primo posto | Attesa |
|---|---|---|---|
| 2 | 127 / 171 | 42.6% | 50.0% |
| 3 | 105 / 80 / 114 | 35.1% | 33.3% |
| 4 | 85 / 73 / 74 / 67 | 28.4% | 25.0% |

| Livello o carattere | Vittorie / posti | Quota |
|---|---|---|
| livello normale | 284 / 903 | 31.5% |
| livello difficile | 431 / 900 | 47.9% |
| livello facile | 181 / 897 | 20.2% |
| carattere equilibrato | 164 / 513 | 32.0% |
| carattere costruttore | 198 / 564 | 35.1% |
| carattere collezionista | 183 / 567 | 32.3% |
| carattere prudente | 181 / 558 | 32.4% |
| carattere mercante | 170 / 498 | 34.1% |

Anomalie:

Nessuna anomalia.

## Regole della campagna: progetti cittadini e catene di eventi (900 partite)

| Misura | Valore | Riferimento |
|---|---|---|
| Partite | 900 | 900 |
| Finite con un vincitore | 893 | 896 |
| Senza vincitore entro 150 giri (obiettivo irraggiungibile) | 7 | 4 |
| Durata in giri: mediana / 95° percentile | 44 / 78 | 47 / 85 |
| Tempo di calcolo per partita: mediana / 95° (ms) | 133.8 / 294.8 | 93.0 / 206.6 |
| Scambi per partita | 2.6 | 2.4 |
| Aste per partita | 8.4 | 8.6 |
| Fallimenti per partita | 2.0 | 2.0 |
| Tipi di mossa usati per partita (varietà) | 17.2 | 15.4 |
| Anomalie (mosse rifiutate, invarianti, pagamenti, blocchi) | 0 | 0 |

Riferimento: le stesse partite con le regole classiche.

| Giocatori | Vittorie per posto | Quota del primo posto | Attesa |
|---|---|---|---|
| 2 | 150 / 146 | 50.7% | 50.0% |
| 3 | 115 / 86 / 98 | 38.5% | 33.3% |
| 4 | 98 / 64 / 74 / 62 | 32.9% | 25.0% |

| Livello o carattere | Vittorie / posti | Quota |
|---|---|---|
| livello normale | 302 / 903 | 33.4% |
| livello difficile | 379 / 900 | 42.1% |
| livello facile | 212 / 897 | 23.6% |
| carattere equilibrato | 154 / 513 | 30.0% |
| carattere costruttore | 197 / 564 | 34.9% |
| carattere collezionista | 198 / 567 | 34.9% |
| carattere prudente | 163 / 558 | 29.2% |
| carattere mercante | 181 / 498 | 36.3% |

Anomalie:

Nessuna anomalia.

## Computer con e senza piani (C6)

90 coppie di partite (30 semi per città), 4 computer normali con caratteri diversi e regole della
campagna attive: due con piani e due senza, a posti alternati. Il riferimento sono le stesse partite con tutti senza piani.

| Misura | Con piani | Senza piani |
|---|---|---|
| Vittorie / posti | 49 / 180 (27.2%) | 41 / 180 (22.8%) |
| Fallimenti / posti | 131 / 180 | 139 / 180 |
| Contributi ai progetti (totale) | 850 | 0 |
| Durata mediana (giri), partite miste / tutti senza piani | 46 | 42 |
| Tipi di mossa per partita, miste / tutti senza piani | 18.2 | 16.9 |
