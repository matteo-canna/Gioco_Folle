# Prestazioni del ciclo 2

Misurate con `npm run prestazioni` il 2026-12-13 su Intel(R) Xeon(R) Processor @ 2.10GHz (4 core), Node v22.23.5.
12 partite tra 4 computer (Lago, Passo Alpino, Isola dei Venti, semi 1-4) con progetti e catene attivi; la partita più lunga ha 1012 mosse.
Tempi su un telefono lento simulato (Chromium con la CPU rallentata): `docs/prestazioni-telefono.md`.

| Operazione | Campioni | p50 (ms) | p95 (ms) |
|---|---|---|---|
| Scelta della mossa del computer (chooseBotAction) | 6705 | 0.01 | 0.53 |
| Piani del computer (botPlans) | 676 | 0.19 | 0.32 |
| Previsione a 1 e 3 giri, 200 campioni (forecast) | 274 | 0.56 | 1.40 |
| Caricamento di un salvataggio a fine partita (readSave) | 12 | 0.33 | 0.54 |
| Scrittura sicura del salvataggio con copia precedente (safeWrite) | 12 | 0.12 | 0.24 |
| Indice del replay di una partita intera (new ReplayIndex) | 12 | 54.18 | 137.35 |
| Salto a una mossa qualunque del replay (stateAt) | 480 | 1.22 | 3.01 |
