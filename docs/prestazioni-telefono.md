# Prestazioni su un telefono lento simulato

Misurate con `npm run prestazioni:telefono` il 2026-12-13 su Intel(R) Xeon(R) Processor @ 2.10GHz.
Stesse misure di `docs/prestazioni-ciclo-2.md`, eseguite in Chromium con la CPU rallentata 4 volte (telefono di
fascia media) e 6 volte (telefono economico). 6 partite tra 4 computer con progetti e catene; la più lunga
ha 1012 mosse. Tempi in millisecondi. La soglia è il tempo oltre cui l'attesa si nota (una mossa del
computer, un salto nel replay) o, per l'indice del replay, il tempo di apertura accettabile.
Limiti: rallenta solo il calcolo, non memoria, grafica 3D o rete; un telefono vero va comunque provato.
L'indice del replay si costruisce a pezzi con `ReplayIndex.build` (al massimo 8 ms alla volta): il tempo totale
resta questo ma la pagina non si blocca.

| Operazione | Chromium p50 / p95 | CPU ÷4 p50 / p95 | CPU ÷6 p50 / p95 | Soglia | Esito a ÷6 |
|---|---|---|---|---|---|
| Scelta della mossa del computer (chooseBotAction) | 0.0 / 0.5 | 0.0 / 2.6 | 0.0 / 3.5 | 50 ms | ok |
| Piani del computer (botPlans) | 0.2 / 0.3 | 0.9 / 2.0 | 1.2 / 2.5 | 16 ms | ok |
| Previsione a 1 e 3 giri, 200 campioni (forecast) | 0.5 / 1.3 | 2.4 / 6.6 | 3.5 / 8.4 | 50 ms | ok |
| Caricamento di un salvataggio a fine partita (readSave) | 0.4 / 1.1 | 1.9 / 2.9 | 2.2 / 4.5 | 100 ms | ok |
| Scrittura sicura del salvataggio con copia precedente (safeWrite) | 0.1 / 0.2 | 1.0 / 1.3 | 0.6 / 1.5 | 50 ms | ok |
| Indice del replay di una partita intera (new ReplayIndex) | 66.8 / 103.5 | 362.9 / 529.0 | 510.6 / 992.8 | 1000 ms | ok |
| Salto a una mossa qualunque del replay (stateAt) | 1.3 / 3.0 | 5.7 / 14.0 | 8.9 / 22.0 | 50 ms | ok |
