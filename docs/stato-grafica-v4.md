# Gioco Folle! · rifinitura del tavolo

Integrazione di Claude fino a #121. Le prove precedenti al ciclo provengono da 7222033. Fra le due serie cambiano anche gli account e la navigazione mobile. Lo scarto fra immagini include quindi lavoro di entrambi. La versione sorgente è 0.2.4, la targhetta usa il numero automatico di build.

| Obiettivo | File principali in src/ui | Controllo | Tavola |
|---|---|---|---|
| R1 | styles/base.css, style.css, index.html e vite.config.ts | peso, offline, accessibilita | [Copertina](anteprime-ciclo-4/r1-home1440.webp) |
| R2 | direction.ts, movePath.ts, main.ts | regia3d, ritmo, eventi | [Asta](anteprime-ciclo-4/dopo-asta1440.webp) |
| R3 | printCard.ts, moments.ts, view.ts, styles/direction.css | 62 carte per lingua | [IT](anteprime-ciclo-4/carte-it.webp) · [EN](anteprime-ciclo-4/carte-en.webp) · [ES](anteprime-ciclo-4/carte-es.webp) |
| R4 | three/puppet.ts, three/characters3d.ts, styles/pieces.css | pedine, regia3d, tokenLayout | [Prima](anteprime-ciclo-4/prima-pedine.webp) · [Dopo](anteprime-ciclo-4/dopo-pedine.webp) |
| R5 | styles/finish.css, index.html | rifinitura, telefoni, ciclo2, stati | [Galleria](anteprime-ciclo-4/) |

## Revisioni

1. La copertina duplicava i valori del tema. Le costanti di stampa vengono espanse da Vite, mentre i temi restano dinamici. Titan passa da 55.712 a 13.064 byte. Il riferimento iniziale era 217.391 byte gzip.
2. Gli avvisi non distinguevano abbastanza bene acquisto, vendita e destinatario. Ogni battuta ha un segno o una scena dedicata. Un tocco annulla i sigilli e la coda conserva al massimo tre elementi visivi insieme.
3. Una decisione era un blocco di testo. Le carte ora condividono simboli, dorso della città, denominazione e impaginazione, con alternative A e B. L’avviso decorativo resta escluso dalla lettura vocale.
4. Anche a grandezza doppia alcuni accessori sembravano uguali. La seconda tavola mostra i modelli con le nuove geometrie nello stesso corpo animato, senza un oggetto di rendering per dettaglio. Le miniature raster restano le originali. Nei ritratti si riduce l’ingrandimento per non tagliare il cappello. La basetta passa da 31% a 29,3% dell’altezza.
5. Con testi tradotti e valori di lunghezza variabile cambiava l’allineamento. Le regole di fine ciclo agiscono su ritorni a capo, numeri, scorrimento, bersagli e visibilità del focus. Le pagine di prova usano i salvataggi di tests/fixtures/ciclo3. Su telefono i collegamenti interni nascosti non sono raggiungibili e la prova fotografica li salta.

## Le venti pedine

| Mestiere | Problema e intervento |
|---|---|
|Banchiere|Silhouette troppo simile al mago. Fascia blu come nel ritratto; cilindro con nastro dorato e baffi (dal 23 dicembre, per restare uguale al personaggio scelto).|
|Poliziotto|Spalle scure indistinte. Gradi dorati.|
|Ladro|Viso scoperto poco identificabile. Mascherina dietro gli occhi.|
|Muratore|Busto uniforme. Bretelle blu a contrasto.|
|Signora|Ombrellino piatto. Bordo avorio.|
|Detective|Lente vuota. Vetro azzurro.|
|Sindaco|Giacca anonima. Fascia tricolore.|
|Pilota|Bandiera bianca ambigua. Scacchi scuri.|
|Chef|Camice bianco piatto. Doppia fila di bottoni.|
|Dottoressa|Valigetta uguale all’affarista. Croce sul davanti.|
|Affarista|Volto generico. Montatura scura.|
|Postino|Busta simile a un pacco. Due lembi obliqui.|
|Giornalista|Fotocamera simile alla valigetta. Obiettivo scuro con riflesso.|
|Aviatore|Elica simile a un bastone. Mozzo e colletto.|
|Pompiere|Divisa rossa senza interruzioni. Banda ad alta visibilità.|
|Atleta|Trofeo simile al dolce. Manici, medaglia e nastro.|
|Capitano|Giacca confondibile con le altre divise. Spalline sotto il berretto bianco.|
|Mago|Punta della bacchetta poco marcata. Scintilla dorata.|
|Pasticcera|Dolce poco distinguibile. Strato rosa.|
|Giardiniere|Abito verde uniforme. Bretelle da lavoro.|

## Regia

Valori nominali in millisecondi da BEAT_MS. Il motore decide sovrapposizioni e battute da saltare. La modalità istantanea usa zero. In movimento ridotto il sigillo usa la sola opacità fino a 140 ms. Dadi, spostamento e carta usano la propria scena, con bandiera per il passaggio al via. La Caserma distingue ingresso e uscita con dado, carta o pagamento. Suoni e vibrazione restano governati dai moduli esistenti.

| Battuta | Segno | Ingresso del sigillo o scena | Normale | Rapida |
|---|---|---|---:|---:|
| dice | dice | Lancio | 400 | 200 |
| move | flag | Percorso e via | 100 | 50 |
| payment | tax | translateX(-32px) rotate(-12deg) | 360 | 180 |
| buy | house | scale(1.7) rotate(-12deg) | 550 | 260 |
| decline | back | translateX(26px) | 350 | 150 |
| auctionStart | auction | rotate(-75deg) | 600 | 250 |
| bid | plus | translateY(25px) | 260 | 120 |
| auctionPass | close | translateX(18px) rotate(25deg) | 250 | 100 |
| auctionEnd | auction | translateY(-28px) rotate(-45deg) | 650 | 300 |
| build | house | translateY(12px) scaleY(.18) | 600 | 250 |
| sell | house | translateY(-18px) rotate(12deg) | 450 | 200 |
| mortgage | mortgage | perspective(200px) rotateY(110deg) | 450 | 200 |
| unmortgage | save | perspective(200px) rotateY(-100deg) | 450 | 200 |
| card | card | Dorso, apertura e uscita | 950 | 420 |
| jail | lock | translateY(-25px) | 800 | 350 |
| trade | trade | rotateY(115deg) | 700 | 300 |
| transfer | pin | translateX(-34px) | 450 | 200 |
| project | project | scaleY(.12) | 650 | 300 |
| chain | chain | rotate(-85deg) scale(.6) | 800 | 350 |
| event | calendar | rotate(-180deg) | 900 | 400 |
| loan | vault | translateY(20px) rotate(-8deg) | 500 | 200 |
| share | collection | translateX(20px) rotate(18deg) | 450 | 200 |
| landmark | hotel | scaleY(.15) translateY(-30px) | 800 | 350 |
| goal | flag | rotate(-20deg) scale(.25) | 1200 | 500 |
| groupComplete | overview | rotateY(-86deg) | 1400 | 600 |
| hotel | hotel | translateY(-27px) | 1200 | 520 |
| bankrupt | mortgage | scale(1.3) rotate(18deg) | 1800 | 800 |
| turn | pawn | translateX(-15px) | 160 | 80 |
| gameOver | trophy | scale(.3) rotate(12deg) | 2400 | 1200 |

## Rifiniture

Le righe descrivono il rischio di impaginazione e la correzione in styles/finish.css salvo il caricamento in index.html. Le immagini mostrano la schermata di riferimento. Per focus, pressione, scorrimento e testo lungo occorre ripetere l’interazione. Un trattino indica che manca la coppia fotografica specifica.

| N. | Schermata | Difetto o rischio | Intervento | Confronto |
|---:|---|---|---|---|
|1|Caricamento|Consigli minuti|Corpo relativo di 1 rem|[prima](anteprime-ciclo-4/prima-caricamento1440.webp) · [dopo](anteprime-ciclo-4/dopo-caricamento1440.webp)|
|2|Caricamento|Righe isolate|Bilanciamento e interlinea 1,4|[prima](anteprime-ciclo-4/prima-caricamento1440.webp) · [dopo](anteprime-ciclo-4/dopo-caricamento1440.webp)|
|3|Caricamento|Movimento ridotto|Stop alle transizioni di barra, testo e uscita|[prima](anteprime-ciclo-4/prima-caricamento1440.webp) · [dopo](anteprime-ciclo-4/dopo-caricamento1440.webp)|
|4|Copertina|Sottotitolo sbilanciato|Bilanciamento del testo|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|5|Copertina|Cifre della versione mobili|Numeri tabulari|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|6|Copertina|Icone compresse|Larghezza conservata|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|7|Copertina|Scorrimento a filo|Margine interno di scorrimento|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|8|Preparazione|Campi lunghi|Larghezza minima azzerata e parole divisibili|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|9|Preparazione|Nome città lungo|Ritorno a capo nella scheda|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|10|Preparazione|Durata instabile|Cifre tabulari|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|11|Preparazione|Suggerimenti densi|Interlinea e righe armonizzate|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|12|Preparazione|Scheda attiva poco evidente|Contorno doppio da tastiera|[prima](anteprime-ciclo-4/prima-home1440.webp) · [dopo](anteprime-ciclo-4/dopo-home1440.webp)|
|13|Pedina|Scelta poco visibile da tastiera|Contorno del pulsante|[prima](anteprime-ciclo-4/prima-pedina1440.webp) · [dopo](anteprime-ciclo-4/dopo-pedina1440.webp)|
|14|Pedina|Campione colore ambiguo al focus|Contorno distanziato|[prima](anteprime-ciclo-4/prima-pedina1440.webp) · [dopo](anteprime-ciclo-4/dopo-pedina1440.webp)|
|15|Regole|Titolo a filo durante la navigazione|Margine di scorrimento verticale|[prima](anteprime-ciclo-4/prima-regole1440.webp) · [dopo](anteprime-ciclo-4/dopo-regole1440.webp)|
|16|Account|Elenco che trascina lo sfondo|Contenimento dello scorrimento|—|
|17|Account|Nomi lunghi|Divisione della parola|—|
|18|Partita|Valori dei giocatori instabili|Numeri tabulari|[prima](anteprime-ciclo-4/prima-otto-giocatori1440.webp) · [dopo](anteprime-ciclo-4/dopo-otto-giocatori1440.webp)|
|19|Partita|Statistiche del turno disallineate|Cifre allineate|[prima](anteprime-ciclo-4/prima-otto-giocatori1440.webp) · [dopo](anteprime-ciclo-4/dopo-otto-giocatori1440.webp)|
|20|Partita|Righe del registro fitte|Interlinea e spazio tra eventi|[prima](anteprime-ciclo-4/prima-otto-giocatori1440.webp) · [dopo](anteprime-ciclo-4/dopo-otto-giocatori1440.webp)|
|21|Partita|Consiglio su due righe sbilanciate|Titolo bilanciato|[prima](anteprime-ciclo-4/prima-otto-giocatori1440.webp) · [dopo](anteprime-ciclo-4/dopo-otto-giocatori1440.webp)|
|22|Partita|Frase del computer fitta|Interlinea 1,45|[prima](anteprime-ciclo-4/prima-otto-giocatori1440.webp) · [dopo](anteprime-ciclo-4/dopo-otto-giocatori1440.webp)|
|23|Partita|Pannelli piccoli in 4K|Dimensioni relative alla finestra|[prima](anteprime-ciclo-4/prima-otto-giocatori1440.webp) · [dopo](anteprime-ciclo-4/dopo-otto-giocatori1440.webp)|
|24|Decisioni|Parole lunghe nei comandi|Divisione di emergenza|[prima](anteprime-ciclo-4/prima-carta1440.webp) · [dopo](anteprime-ciclo-4/dopo-carta1440.webp)|
|25|Decisioni|Focus tagliato|Contorno interno|[prima](anteprime-ciclo-4/prima-carta1440.webp) · [dopo](anteprime-ciclo-4/dopo-carta1440.webp)|
|26|Decisioni|Titolo orfano|Testo bilanciato|[prima](anteprime-ciclo-4/prima-carta1440.webp) · [dopo](anteprime-ciclo-4/dopo-carta1440.webp)|
|27|Acquisto e costruzione|Prezzo variabile|Numeri tabulari|[prima](anteprime-ciclo-4/prima-costruzione1440.webp) · [dopo](anteprime-ciclo-4/dopo-costruzione1440.webp)|
|28|Acquisto e costruzione|Confronto affitti difficile|Cifre di pari larghezza|[prima](anteprime-ciclo-4/prima-costruzione1440.webp) · [dopo](anteprime-ciclo-4/dopo-costruzione1440.webp)|
|29|Acquisto e costruzione|Preventivo irregolare|Numeri allineati|[prima](anteprime-ciclo-4/prima-costruzione1440.webp) · [dopo](anteprime-ciclo-4/dopo-costruzione1440.webp)|
|30|Caserma|Totale dei dadi stretto|Spaziatura delle cifre|[prima](anteprime-ciclo-4/prima-caserma1440.webp) · [dopo](anteprime-ciclo-4/dopo-caserma1440.webp)|
|31|Scambio|Gruppi troppo larghi|Ritorno a capo|[prima](anteprime-ciclo-4/prima-scambio-aperto1440.webp) · [dopo](anteprime-ciclo-4/dopo-scambio-aperto1440.webp)|
|32|Scambio|Totali disallineati|Cifre tabulari|[prima](anteprime-ciclo-4/prima-scambio-aperto1440.webp) · [dopo](anteprime-ciclo-4/dopo-scambio-aperto1440.webp)|
|33|Scambio|Differenza poco leggibile|Lettere distanziate|[prima](anteprime-ciclo-4/prima-scambio-aperto1440.webp) · [dopo](anteprime-ciclo-4/dopo-scambio-aperto1440.webp)|
|34|Scambio|Verdetto sbilanciato|Titolo bilanciato|[prima](anteprime-ciclo-4/prima-scambio-aperto1440.webp) · [dopo](anteprime-ciclo-4/dopo-scambio-aperto1440.webp)|
|35|Scambio|Pulsanti affollati|Righe separate|[prima](anteprime-ciclo-4/prima-scambio-aperto1440.webp) · [dopo](anteprime-ciclo-4/dopo-scambio-aperto1440.webp)|
|36|Asta|Offerta poco evidente|Peso 850 e cifre distanziate|[prima](anteprime-ciclo-4/prima-asta1440.webp) · [dopo](anteprime-ciclo-4/dopo-asta1440.webp)|
|37|Asta|Nomi lunghi|Righe multiple|[prima](anteprime-ciclo-4/prima-asta1440.webp) · [dopo](anteprime-ciclo-4/dopo-asta1440.webp)|
|38|Asta|Puntate instabili|Numeri tabulari|[prima](anteprime-ciclo-4/prima-asta1440.webp) · [dopo](anteprime-ciclo-4/dopo-asta1440.webp)|
|39|Debito|Titolo sbilanciato|Righe bilanciate|[prima](anteprime-ciclo-4/prima-debito1440.webp) · [dopo](anteprime-ciclo-4/dopo-debito1440.webp)|
|40|Debito|Etichette lunghe|Interlinea e ritorno a capo|[prima](anteprime-ciclo-4/prima-debito1440.webp) · [dopo](anteprime-ciclo-4/dopo-debito1440.webp)|
|41|Debito|Lista che trascina la pagina|Scorrimento contenuto|[prima](anteprime-ciclo-4/prima-debito1440.webp) · [dopo](anteprime-ciclo-4/dopo-debito1440.webp)|
|42|Debito|Rate variabili|Cifre allineate|[prima](anteprime-ciclo-4/prima-debito1440.webp) · [dopo](anteprime-ciclo-4/dopo-debito1440.webp)|
|43|Impostazioni|Finestra che trascina lo sfondo|Contenimento dello scorrimento|[prima](anteprime-ciclo-4/prima-preferenze1440.webp) · [dopo](anteprime-ciclo-4/dopo-preferenze1440.webp)|
|44|Profilo|Storico fitto|Interlinea maggiore|[prima](anteprime-ciclo-4/prima-profilo1440.webp) · [dopo](anteprime-ciclo-4/dopo-profilo1440.webp)|
|45|Profilo|Pulsanti piccoli|Minimo 44 px|[prima](anteprime-ciclo-4/prima-profilo1440.webp) · [dopo](anteprime-ciclo-4/dopo-profilo1440.webp)|
|46|Profilo|Statistiche instabili|Numeri tabulari|[prima](anteprime-ciclo-4/prima-profilo1440.webp) · [dopo](anteprime-ciclo-4/dopo-profilo1440.webp)|
|47|Campagna|Titoli di scenario irregolari|Bilanciamento|[prima](anteprime-ciclo-4/prima-campagna1440.webp) · [dopo](anteprime-ciclo-4/dopo-campagna1440.webp)|
|48|Campagna|Tappe difficili da toccare|Minimo 44 px|[prima](anteprime-ciclo-4/prima-campagna1440.webp) · [dopo](anteprime-ciclo-4/dopo-campagna1440.webp)|
|49|Allenamento|Spiegazione densa|Testo con interlinea maggiore|[prima](anteprime-ciclo-4/prima-allenamento1440.webp) · [dopo](anteprime-ciclo-4/dopo-allenamento1440.webp)|
|50|Allenamento|Icona compressa|Dimensioni conservate|[prima](anteprime-ciclo-4/prima-allenamento1440.webp) · [dopo](anteprime-ciclo-4/dopo-allenamento1440.webp)|
|51|Catene|Opzioni su una riga|Ritorno a capo e interlinea|[prima](anteprime-ciclo-4/prima-catena-scelta1440.webp) · [dopo](anteprime-ciclo-4/dopo-catena-scelta1440.webp)|
|52|Progetti|Avanzamento instabile|Numeri tabulari|[prima](anteprime-ciclo-4/prima-progetto-fase-21440.webp) · [dopo](anteprime-ciclo-4/dopo-progetto-fase-21440.webp)|
|53|Replay|Passi disallineati|Numeri tabulari|[prima](anteprime-ciclo-4/prima-replay1440.webp) · [dopo](anteprime-ciclo-4/dopo-replay1440.webp)|
|54|Replay|Comandi piccoli|Minimo 44 px|[prima](anteprime-ciclo-4/prima-replay1440.webp) · [dopo](anteprime-ciclo-4/dopo-replay1440.webp)|
|55|Finale e premiazione|Titolo irregolare|Righe bilanciate|[prima](anteprime-ciclo-4/prima-fine-giri1440.webp) · [dopo](anteprime-ciclo-4/dopo-fine-giri1440.webp)|
|56|Finale e premiazione|Vincitore poco marcato|Peso maggiore|[prima](anteprime-ciclo-4/prima-fine-giri1440.webp) · [dopo](anteprime-ciclo-4/dopo-fine-giri1440.webp)|
|57|Finale e premiazione|Momenti affollati|Righe spaziate|[prima](anteprime-ciclo-4/prima-fine-giri1440.webp) · [dopo](anteprime-ciclo-4/dopo-fine-giri1440.webp)|
|58|Telecomando|Codice difficile da copiare|Selezione integrale|[prima](anteprime-ciclo-4/prima-telecomando1440.webp) · [dopo](anteprime-ciclo-4/dopo-telecomando1440.webp)|
|59|Telecomando|QR sfumato|Bordi netti SVG|[prima](anteprime-ciclo-4/prima-telecomando1440.webp) · [dopo](anteprime-ciclo-4/dopo-telecomando1440.webp)|
|60|Telecomando|Chiusura piccola|Minimo 44 px|[prima](anteprime-ciclo-4/prima-telecomando1440.webp) · [dopo](anteprime-ciclo-4/dopo-telecomando1440.webp)|
|61|Sala online|Nomi lunghi|Parole divisibili|[prima](anteprime-ciclo-4/prima-sala1440.webp) · [dopo](anteprime-ciclo-4/dopo-sala1440.webp)|
|62|Sala online|Codice compatto|Spaziatura maggiore|[prima](anteprime-ciclo-4/prima-sala1440.webp) · [dopo](anteprime-ciclo-4/dopo-sala1440.webp)|
|63|Sala online|Azioni vicine|Righe separate e 44 px|[prima](anteprime-ciclo-4/prima-sala1440.webp) · [dopo](anteprime-ciclo-4/dopo-sala1440.webp)|

## Prove di gioco

Le schermate del turno sul Lago mostrano [lancio](anteprime-ciclo-4/dopo-turno0-roll.webp), [arrivo](anteprime-ciclo-4/dopo-esito0-roll.webp), [acquisto](anteprime-ciclo-4/dopo-turno1-buy.webp), [saldo](anteprime-ciclo-4/dopo-esito1-buy.webp), [fine turno](anteprime-ciclo-4/dopo-turno2-endTurn.webp) e [passaggio](anteprime-ciclo-4/dopo-esito2-endTurn.webp).

| Città | Tavolo 2D | Tavolo 3D |
|---|---|---|
| Lago | [1440](anteprime-ciclo-4/dopo-lago2d1440.webp) | [1440](anteprime-ciclo-4/dopo-lago3d1440.webp) |
| Alpi | [390](anteprime-ciclo-4/dopo-alpi2d390.webp) | [820](anteprime-ciclo-4/dopo-alpi3d820.webp) |
| Venti | [820](anteprime-ciclo-4/dopo-venti2d820.webp) | [390](anteprime-ciclo-4/dopo-venti3d390.webp) |

In 4K i pannelli lasciavano vuoti laterali troppo ampi. La seconda prova adatta sia i margini del tabellone sia la colonna del riepilogo. [Prima](anteprime-ciclo-4/dopo-venti2d3840.webp) · [Dopo](anteprime-ciclo-4/large-venti2d3840.webp) · [Testo al 200% della base 4K](anteprime-ciclo-4/large-testo200.webp). Il test riguarda la dimensione radice e non raddoppia i valori fissi in pixel. La schermata [account](anteprime-ciclo-4/dopo-account1440.webp) è presente solo dopo l’integrazione.

Sono stati rigenerati i 25 stati e i registri di controllo. In Chromium sono passate 10 prove mirate, incluse due verifiche axe sui problemi gravi, due offline, tre partite brevi 2D fino alla fine con progetti e catene, un primo giro classico a otto e due prove dei telefoni. Due schede ricevono i posti distinti tramite il codice del QR sulla rete simulata. La prova con un telefono verifica anche il turno. Il replay lungo è stato aperto, senza attendere la riproduzione integrale.

Sul Mac sotto carico 862 test unitari sono passati, 24 sono scaduti e Vitest ha segnalato otto timeout di comunicazione. Nel primo controllo della PR su GitHub sono passati tutti gli 886 test unitari, 100 prove browser e la build universale Mac. Per l’esito sul commit di consegna consultare la [PR 122](https://github.com/matteo-canna/Gioco_Folle/pull/122/checks). Non sono state alzate le soglie.

## Verifica umana

Con VoiceOver attivo, partire dalla scelta del giocatore e navigare per pulsanti. Verificare che ogni pedina abbia un nome, giocare fino a una scelta, ascoltare una sola lettura del testo e scegliere la seconda opzione. Riaprire il registro, chiudere con Esc e controllare il ritorno del focus. Ripetere sul telecomando con testo al 200%.

## Limiti

La galleria non è una certificazione di tutte le combinazioni di città, ora, qualità, postura, dispositivo e tema. Le prove di disposizione non escludono ogni contatto tra accessori. Restano da misurare i fotogrammi lunghi su telefono fisico, da controllare il 200% e il 4K su hardware reale e da completare la revisione del replay lungo condiviso, delle specializzazioni e delle icone residue. I percorsi automatici brevi non equivalgono a partite intere in ciascuna combinazione.
