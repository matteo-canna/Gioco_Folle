# Secondo ciclo grafico · 13 dicembre 2026

Il gioco mantiene Lago dell’Imbarcadero, Passo Alpino e Isola dei Venti. Le partite classiche conservano le proprie regole. Il progetto include le modifiche della campagna e dei telefoni fino alla PR #103.

| Obiettivo | Risultato e verifica ripetibile |
|---|---|
| 1 · Lago | Attracco con decelerazione, passerella, imbarco e apertura del mercato. Il test transit campiona centro e perimetro di ogni scafo in 1.001 posizioni. |
| 2 · Alpi | Vagoni distanziati sulla stessa curva, pensilina, porte, neve e imbocco della galleria orientato sul binario. Il test transit controlla gli intervalli in curva. |
| 3 · Venti | Vento condiviso, schiuma guidata dalla profondità, restauro del faro, terrazze e scalinate. |
| 4 · Architettura | Volumi graduati, tetti e insegne locali, chiusura per ipoteca. La geometria si ricostruisce dallo stato della partita. |
| 5 · Luce | Quattro luci per città. Il test galleria acquisisce 12 viste a camera bloccata. Con il server di sviluppo si confrontano anche in tests/luci.html. |
| 6 · Abitanti | Corsie su tratti asciutti continui, gruppi e soste. Il test expedition controlla quota, acqua e distanza fra fotogrammi. |
| 7 · Pedine | Sguardi, presa, appoggio, mantello e sciarpa. Verifica di 17 articolazioni e trasformazioni dei 20 personaggi. |
| 8 · Transazioni | Riepilogo dei passaggi di denaro e titoli. Annulla interrompe gli effetti e ripristina lo stato. |
| 9 · Regia | Aste, duelli e lavori completati. Precedenza alla camera manuale, salto con un tocco e movimento ridotto. |
| 10 · Replay e foto | Capitoli indicizzati a intervalli, filtri per persona e confronto fra mosse a schermo intero. Tre composizioni, fuoco e PNG della sola città. |
| 11 · Ripresa | Miniatura, data locale, giro, obiettivo e differenze delle regole. Il test diario-ui verifica il registro dopo il caricamento. |
| 12 · Finanze | Stime a uno e tre giri, scadenze certe e rischio di deficit. Pannello ridimensionabile, dati nascosti al passaggio di mano. |
| 13 · Offerte | Tre alternative al massimo, confronto prima/dopo, bozza e selezione delle caselle. |
| 14 · Campagna | 18 tappe con titoli in tre lingue, medaglie, nove progetti e calendario delle conseguenze. Il test diario-ui riproduce i 18 registri fino al premio. |
| 15 · Carriera | Tre percorsi per profilo, requisiti e livelli. Sfide con record e archivio, 12 esercizi con tre suggerimenti e seconda prova. |
| 16 · Accessibilità | Simboli in 3D e nella mappa, progetti in 2D, comandi tattili principali da 44 px, focus e orientamento orizzontale. |
| 17 · Continuità | Prove di dieci riaperture del replay e dieci cambi di vista. Simulazione della perdita del contesto WebGL e controllo del salvataggio. |
| 18 · Collaudo | Playwright copre le tre città in 2D e 3D a 360 e 1280 px, rotazione a 800 × 360, diario, lingue, offline, profili, rete, telefoni e accessibilità. |

## Come leggere le misure

Dopo la build, eseguire `npm run e2e -- ciclo2.spec.ts`. I log «Misura tabellone» riportano browser, densità dei pixel, tempi mediani e p95 fra richieste di fotogramma, byte trasferiti e, quando disponibili, chiamate di disegno, triangoli, geometrie e texture di Three.js. Le geometrie e le texture sono conteggi, non una misura in byte della memoria della GPU.

Le misure automatiche usano Chromium con movimento ridotto. La prova in finestra stretta e quella su Pixel emulato non certificano la fluidità su telefoni fisici. Per il confronto prima e dopo su hardware reale occorrono lo stesso dispositivo, lo stesso browser e la stessa qualità. Restano da validare su GPU differenti gli obiettivi di 60 e 30 fps e le eventuali intersezioni visive degli accessori in tutte le pose.
