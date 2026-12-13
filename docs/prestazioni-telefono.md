# Prestazioni su un telefono lento simulato

Misurate con `npm run prestazioni:telefono` il 2026-12-13 su Intel(R) Xeon(R) Processor @ 2.30GHz.
Stesse misure di `docs/prestazioni-ciclo-2.md`, eseguite in Chromium con la CPU rallentata 4 volte (telefono di
fascia media) e 6 volte (telefono economico). 6 partite tra 4 computer con progetti e catene; la più lunga
ha 1012 mosse. Tempi in millisecondi. La soglia è il tempo oltre cui l'attesa si nota (una mossa del
computer, un salto nel replay) o, per l'indice del replay, il tempo di apertura accettabile.
Limiti: rallenta solo il calcolo, non memoria, grafica 3D o rete; un telefono vero va comunque provato.
L'indice del replay si costruisce a pezzi con `ReplayIndex.build` (al massimo 8 ms alla volta): il tempo totale
resta questo ma la pagina non si blocca.

| Operazione | Chromium p50 / p95 | CPU ÷4 p50 / p95 | CPU ÷6 p50 / p95 | Soglia | Esito a ÷6 |
|---|---|---|---|---|---|
| Scelta della mossa del computer (chooseBotAction) | 0.0 / 0.5 | 0.0 / 2.8 | 0.0 / 4.6 | 50 ms | ok |
| Piani del computer (botPlans) | 0.2 / 0.3 | 0.8 / 1.9 | 1.4 / 3.0 | 16 ms | ok |
| Previsione a 1 e 3 giri, 200 campioni (forecast) | 0.5 / 1.3 | 2.4 / 6.4 | 4.1 / 8.9 | 50 ms | ok |
| Caricamento di un salvataggio a fine partita (readSave) | 0.4 / 0.6 | 1.2 / 4.1 | 3.3 / 5.1 | 100 ms | ok |
| Scrittura sicura del salvataggio con copia precedente (safeWrite) | 0.2 / 0.2 | 0.5 / 1.0 | 1.6 / 1.7 | 50 ms | ok |
| Indice del replay di una partita intera (new ReplayIndex) | 67.6 / 90.1 | 378.2 / 680.8 | 649.2 / 866.1 | 1000 ms | ok |
| Salto a una mossa qualunque del replay (stateAt) | 1.1 / 3.0 | 6.3 / 19.9 | 9.8 / 30.7 | 50 ms | ok |

## Turno del computer con il motore in background (ciclo 3)

La partita come la gioca la pagina: 3 partite tra 4 computer con progetti e catene, al più 400
mosse ciascuna. A ogni mossa la pagina chiede la mossa del computer e la previsione del posto 0 al motore
(`createEngineClient`), applica la mossa, calcola battute e ritmo (`describeStep`, `paceStep`) e aspetta un
fotogramma; a fine partita apre il replay (`engine.replayIndex`). "Blocchi" sono i compiti del thread principale
oltre 50 ms (PerformanceObserver `longtask`); "parte sincrona" è il tempo più lungo passato dalla pagina in una
mossa (applyAction + battute + ritmo). Senza Worker la previsione e l'indice del replay si calcolano nella pagina
(l'indice a pezzi da 8 ms).

| CPU | Motore | Modo | Mosse | Blocchi > 50 ms | Blocco più lungo | Parte sincrona max | Mossa del computer p50 / p95 | describeStep p50 / p95 | Previsione p50 / p95 | Salvataggio p50 / p95 | Apertura replay |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ÷4 | pagina | direct | 1200 | 1 | 87.0 | 14.9 | 1.2 / 4.5 | 0.4 / 1.3 | 5.1 / 9.1 | 2.3 / 4.1 | 529.5, 544.8, 417.9 |
| ÷4 | Worker | worker | 1200 | 0 | — | 25.7 | 1.6 / 4.4 | 0.2 / 1.3 | 2.0 / 6.4 | 2.2 / 5.3 | 98.1, 47.1, 54.0 |
| ÷6 | pagina | direct | 1200 | 1 | 66.0 | 29.5 | 1.6 / 7.1 | 0.7 / 2.0 | 7.8 / 15.6 | 3.2 / 6.2 | 446.4, 412.2, 766.0 |
| ÷6 | Worker | worker | 1200 | 0 | — | 35.0 | 2.1 / 3.9 | 0.6 / 2.0 | 2.5 / 5.6 | 3.3 / 6.2 | 57.1, 77.1, 48.8 |

Campioni per riga: mossa del computer e describeStep una volta per mossa; previsione (attesa per intero, 200
simulazioni) e salvataggio per la ripresa (`ResumeWriter`: testo del record + `localStorage` con copia
precedente) una volta ogni 10 mosse; replay una volta per partita. Con il motore in background la previsione non
occupa la pagina (il tempo è l'attesa del risultato); nella pagina blocca per tutta la sua durata.
