# Gioco Folle! · Il tavolo e la carta

Aprire `/sdrogopoli/stile.html` con `npm run dev`. Questa pagina separata dal punto di ingresso della build serve a confrontare i comandi su carta e feltro, provare Tab, pressione e passaggio del puntatore e controllare le icone alla stessa scala.

## Materia e contrasto

Il feltro (--bg, #0c1712) regge il tavolo. Il legno (--wood, #40251b) ne definisce il bordo. Le finestre usano --panel e --ink. Su carta (--paper, #fff5da) usare --print (#302316) tramite .paper-surface. Oro (--gold, #e6be60) per bordi e premi, smeraldo per l'azione principale, rosso per pericolo. Mai testo oro su carta chiara. Per i quartieri usare il colore dei dati della città, inkOn per le scritte, una tinta al 20% su carta per i fondi e una miscela al 60% con inchiostro per i bordi. Associare sempre nome o simbolo al colore.

## Tipografia

Conserviamo Fraunces per il contrasto fra tratti nei titoli, Plus Jakarta Sans per le etichette e JetBrains Mono per i contatori. I tre file variabili latini provengono da Fontsource e sono inclusi con licenza OFL in docs/fonts. Precarichiamo solo titolo e testo. Importi con cifre tabellari. Scala in rem 0,875 per le didascalie, 1 per il testo, 1,25 per i pannelli, 1,75 per le finestre e 2,35–3,35 per il titolo. Andare a capo prima di ridurre il corpo.

## Componenti

Spazi di 4, 8, 12, 16 e 24 px. Raggi 6 per i campi, 10 per i pulsanti e 16 per le superfici. --shadow-s solleva un comando, --shadow distingue una finestra dal tavolo. Un solo comando primario per decisione. Al passaggio schiarire la superficie, alla pressione abbassarla di 1–2 px. Doppio anello per il focus, etichetta persistente per la selezione, opacità ridotta per un comando indisponibile. Il focus deve rimanere visibile anche sul pulsante primario.

Griglia delle icone 24 × 24, tratto 1,85, giunti e terminali tondi. Usare toolIcon con testo visibile oppure aria-label tradotta sul pulsante. Evitare di leggere due volte lo stesso comando.

## Movimento

--quick (90 ms) per la pressione, --normal (180 ms) per un cambio di stato, --ceremony (420 ms) per una premiazione. --settle rallenta l'arrivo senza rimbalzo. Con movimento ridotto mostrare il risultato subito, conservando il riepilogo testuale.
