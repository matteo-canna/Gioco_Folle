# Prestazioni del ciclo 2

Misurate con `npm run prestazioni` il 2026-12-13 su Intel(R) Xeon(R) Processor @ 2.10GHz (4 core), Node v22.23.5.
12 partite tra 4 computer (Lago, Passo Alpino, Isola dei Venti, semi 1-4) con progetti e catene attivi; la partita più lunga ha 1013 mosse.
Numeri da contenitore cloud: su un telefono di fascia media aspettarsi tempi 3-6 volte più alti (non misurato).

| Operazione | Campioni | p50 (ms) | p95 (ms) |
|---|---|---|---|
| Scelta della mossa del computer (chooseBotAction) | 7433 | 0.01 | 0.72 |
| Piani del computer (botPlans) | 749 | 0.23 | 0.41 |
| Previsione a 1 e 3 giri, 200 campioni (forecast) | 303 | 0.67 | 1.99 |
| Caricamento di un salvataggio a fine partita (readSave) | 12 | 0.40 | 0.88 |
| Scrittura sicura del salvataggio con copia precedente (safeWrite) | 12 | 0.16 | 0.30 |
| Indice del replay di una partita intera (new ReplayIndex) | 12 | 83.44 | 211.36 |
| Salto a una mossa qualunque del replay (stateAt) | 480 | 1.60 | 4.44 |
