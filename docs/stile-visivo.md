# Gioco Folle! · guida visiva 0.2.4

Dal 23 dicembre il gioco è un tavolo buono. La copertina vermiglia è il coperchio della scatola, posato sul panno verde. In partita ciò che si legge sta su carta crema, ciò che incornicia è lacca prugna con filo d’ottone, e la mossa da fare è l’unico pulsante rosso, uguale su computer e telefono. Lo stile della partita è in `src/ui/styles/salotto.css`, le figure originali delle caselle sono in `src/assets/tavolo/` e valgono sia in 2D sia in 3D. Feltro, legno e metallo rimangono nei materiali del gioco e nelle finiture scelte. Le bande di proprietà e i colori assegnati dai giocatori conservano il significato originale.

## Tipi e misure

Titan One serve per titolo e chiamate brevi, con ripiego Arial Bold compensato. Plus Jakarta Sans serve per frasi e comandi, JetBrains Mono per saldi e dati a larghezza stabile, Fraunces per titoli editoriali e tavole stampate. I quattro ruoli separano voce, lettura, cifre e stampa. I caratteri sono locali, con licenze OFL incluse dalla build. Il sottoinsieme WOFF2 di Titan copre il latino IT, EN, ES e la punteggiatura. La moneta Ƒ appartiene al blocco Latin Extended B.

Usare la scala 4, 8, 12, 16, 24 per lo spazio e almeno 44 px per i comandi. Testi in rem, andare a capo prima di ridurre il corpo. La variante scura scalda la carta della configurazione, quella chiara schiarisce l’inchiostro del tavolo. Non invertire il contrasto di un singolo campo.

## Sorgente e verifica

In src/ui/styles/base.css le variabili semantiche dipendono dal contesto. I valori fissi con prefisso --art- sono costanti di stampa, raggruppate per componente di origine e ruolo, con varianti numerate per i valori storici distinti. Vite espande solo queste costanti a fine elaborazione PostCSS. Questo evita di spedire centinaia di nomi al browser. Le variabili di tema e le miscele basate su proprietario e distretto restano dinamiche. Per i nuovi movimenti usare la curva di assestamento e le durate comuni. Con movimento ridotto usare un cambio statico o una dissolvenza.

## Scene animate

`src/ui/scene.ts` (stile in `scena.css`) disegna sopra il tabellone dadi, atti timbrati, monete, case, carte, martello d’asta, sbarre, quartieri completi e fallimenti. Parte dalle battute di `direct()`, dura in proporzione alla battuta (quindi segue la velocità scelta), non riceve tocchi e non fa aspettare: la mossa seguente o un tocco la cancella. Muove solo `transform` e `opacity`. Con movimento ridotto o velocità istantanea non parte.

## Confronti

[Prima del riordino](anteprime-ciclo-4/prima-home1440.webp) · [Dopo la conversione del carattere](anteprime-ciclo-4/r1-home1440.webp). La galleria stile.html controlla la scala dei caratteri e la famiglia dei pulsanti.

### Come leggere il confronto

[Da evitare](anteprime-ciclo-4/prima-pedine.webp) · Il contorno scuro del cilindro avvicina il banchiere al mago. Nella stessa tavola il premio dell’atleta e il dolce della pasticcera hanno quasi la stessa sagoma.

[Versione corretta](anteprime-ciclo-4/dopo-pedine.webp) · Dal 23 dicembre il banchiere ha di nuovo cilindro e baffi, come nel ritratto: lo distinguono dal mago la fascia blu e la giacca verde. Per distinguere la coppa si leggono i manici, per il dolce la fascia di glassa. Controllare queste differenze anche in assenza del colore del giocatore.
