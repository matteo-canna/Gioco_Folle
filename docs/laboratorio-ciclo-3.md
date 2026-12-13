# Laboratorio di simulazione del ciclo 3

Generato con `npm run laboratorio -- --semi 100 --piani 30 --profondi 10 --uscita docs/laboratorio-ciclo-3` il 2026-12-13.
Macchina: Intel(R) Xeon(R) Processor @ 2.30GHz (4 core), Node v22.23.5. Tempo totale: 185 s.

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
| Tempo di calcolo per partita: mediana / 95° (ms) | 65.3 / 145.7 |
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
| Finite con un vincitore | 895 | 896 |
| Senza vincitore entro 150 giri (obiettivo irraggiungibile) | 5 | 4 |
| Durata in giri: mediana / 95° percentile | 44 / 76 | 47 / 85 |
| Tempo di calcolo per partita: mediana / 95° (ms) | 88.1 / 194.0 | 65.3 / 145.7 |
| Scambi per partita | 2.6 | 2.4 |
| Aste per partita | 8.2 | 8.6 |
| Fallimenti per partita | 2.0 | 2.0 |
| Tipi di mossa usati per partita (varietà) | 17.2 | 15.4 |
| Anomalie (mosse rifiutate, invarianti, pagamenti, blocchi) | 0 | 0 |

Riferimento: le stesse partite con le regole classiche.

| Giocatori | Vittorie per posto | Quota del primo posto | Attesa |
|---|---|---|---|
| 2 | 134 / 162 | 45.3% | 50.0% |
| 3 | 97 / 86 / 116 | 32.4% | 33.3% |
| 4 | 84 / 65 / 76 / 75 | 28.0% | 25.0% |

| Livello o carattere | Vittorie / posti | Quota |
|---|---|---|
| livello normale | 299 / 903 | 33.1% |
| livello difficile | 396 / 900 | 44.0% |
| livello facile | 200 / 897 | 22.3% |
| carattere equilibrato | 154 / 513 | 30.0% |
| carattere costruttore | 203 / 564 | 36.0% |
| carattere collezionista | 187 / 567 | 33.0% |
| carattere prudente | 169 / 558 | 30.3% |
| carattere mercante | 182 / 498 | 36.5% |

Anomalie:

Nessuna anomalia.

## Computer con e senza piani (C6)

90 coppie di partite (30 semi per città), 4 computer normali con caratteri diversi e regole della
campagna attive: due con piani e due senza, a posti alternati. Il riferimento sono le stesse partite con tutti senza piani.

| Misura | Con piani | Senza piani |
|---|---|---|
| Vittorie / posti | 50 / 180 (27.8%) | 40 / 180 (22.2%) |
| Fallimenti / posti | 130 / 180 | 140 / 180 |
| Contributi ai progetti (totale) | 613 | 0 |
| Durata mediana (giri), partite miste / tutti senza piani | 42 | 42 |
| Tipi di mossa per partita, miste / tutti senza piani | 18.2 | 16.9 |

## Controlli profondi del ciclo 3: battute e vista privata

90 partite (10 semi per città e numero di giocatori) con progetti, catene, obiettivi segreti e aste
segrete: a ogni mossa si controlla che le battute di `describeStep` tornino con lo stato (soldi, piatto, passaggi di
proprietà, momenti forti, id) e che la vista privata di chi muove dica il vero senza segreti degli altri
(`checkBeats`, `checkPrivateView` in `src/analysis/invariants.ts`). Mosse controllate: 37413.

Anomalie:

Nessuna anomalia.
