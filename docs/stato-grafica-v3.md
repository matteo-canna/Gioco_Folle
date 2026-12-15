# Grafica del ciclo 3 · verifica del 13 dicembre 2026

Ramo `ia/grafica-ciclo-3`, integrato con `main` al commit 7c553a2. La versione giocabile esaminata è 9069524 per il 2D su computer, 804e3be per il 3D e le partite complete. La PR resta in bozza. [Guida visiva](stile-visivo.md) e [contratti del motore](contratti-ciclo-3.md).

## Cosa controllare

I percorsi brevi indicano file in src/ui e prove in e2e. Le prove indicate coprono singoli comportamenti. Le righe con verifiche aperte richiedono un altro passaggio prima dell'approvazione.

| Obiettivo | File | Prova o verifica manuale | Anteprima o limite |
|---|---|---|---|
| G1 · Stile | styles/base.css, styles/gallery.css, stile.html | Aprire la galleria in sviluppo | Restano valori CSS locali |
| G2 · Caratteri | public/fonts, index.html, vite.config.ts | offline.spec.ts | Controllare i numeri nella colonna azioni |
| G3 · Icone | atlas.ts, view.ts | stampa.spec.ts | Restano simboli testuali |
| G4 · Avvio | setup.ts, styles/setup.css | offline.spec.ts | Copertina e ripresa |
| G5 · Tabellone | mapTools.ts, styles/board2d.css, view.ts | ciclo2.spec.ts | Tutte le coppie 2D sotto |
| G6 · Ambiente | three/coast.ts, three/materials.ts, three/boardTextures.ts | ciclo2.spec.ts, gesti3d.spec.ts | Tutte le coppie 3D sotto |
| G6b · Pedine | three/pieces.ts, lookPicker.ts | personaggi.spec.ts | Da rivedere tutte e 20 da vicino |
| G7 · Movimento | movePath.ts, main.ts, three/board3d.ts | partita.spec.ts | Salti e ritmo condivisi. Restano eventi senza animazione dedicata |
| G8 · Pannelli | view.ts, styles/extras.css | telefono.spec.ts | Saldo e azioni in orizzontale |
| G9 · Decisioni | view.ts | flussi.spec.ts | Acquisto, asta, scambio e tentativi in Caserma. Carta da rivedere |
| G10 · Progetti | campaignView.ts | interfaccia.spec.ts | Tre fasi e quota. Da completare il percorso delle catene |
| G11 · Previsione | main.ts, view.ts | interfaccia.spec.ts, offline.spec.ts, telefoni.spec.ts | Controllare riservatezza. Spiegazione dei piani dei computer aperta |
| G12 · Campagna | campaignView.ts | ciclo2.spec.ts | Da rivedere tutte le tappe |
| G13 · Carriera | league.ts, setup.ts | giornaliera.spec.ts | Da rivedere allenamento e specializzazioni |
| G14 · Replay | moments.ts | partita.spec.ts | Da verificare la condivisione di una partita lunga |
| G15 · Telefoni | phones.ts, summary.ts | telefoni.spec.ts | Da provare su due telefoni fisici |
| G16 · Accessibilità | styles, src/i18n | accessibilita.spec.ts, tastiera.spec.ts, lingua.spec.ts | Aperta la verifica con lettore di schermo, zoom 200% e 4K |
| G17 · Fluidità | three/board3d.ts | memoria3d.spec.ts, ciclo2.spec.ts | FPS e memoria su hardware reale da misurare |
| G18 · Rifinitura | interfaccia completa | Partite automatiche e revisione visiva | Giro di 30 rifiniture ancora aperto |
| G19 · Consegna | docs/anteprime-ciclo-3 | Confrontare a pari dimensioni | Copertura parziale delle finestre |

## Giri di critica

1. **Avvio e lettura**. I caratteri cambiavano senza rete. Inclusi tre font con licenze e precaricamento offline. La copertina conserva le scelte passando alle modalità.
2. **Spazio sul telefono**. Le azioni sotto la mappa in orizzontale riducevano il tabellone a una striscia. Ora sono affiancate e la prova richiede un'altezza superiore a 290 px a 800 × 360.
3. **Caselle**. I nomi lunghi si spezzavano. Introdotte forme brevi in tre lingue con nome completo nella scheda. Il trascinamento evita aperture involontarie.
4. **Rilievo e movimento**. Differenziati costa, vento e cornice. Le pedine si orientano verso la camera e seguono il percorso con il ritmo del motore anche in 2D.
5. **Configurazione**. Con due persone la scelta Classica poteva tornare a Rapida. Limitato il riconoscimento dei posti ai soli campi numerati.
6. **Decisioni e privacy**. Resi espliciti il saldo dopo l'acquisto, il confronto fra offerta e prezzo, i tentativi e il contributo al progetto. La previsione personale rimane nascosta sul tavolo condiviso e durante il passaggio.

7. **Comandi e dati condivisi**. La barra copriva i prezzi inferiori. Riservato spazio sotto la mappa. I test confrontavano anche le riserve personali. Ora confrontano i dati pubblici e verificano il proprietario della riserva separatamente.

## Confronti

Le coppie mostrano partite indipendenti. Distribuzione delle proprietà e avvisi possono cambiare. Il telefono è simulato in orizzontale a 800 × 360, il computer a 1280 × 800.

| Città | Vista | Schermo | Prima | Dopo |
|---|---|---|---|---|
| Lago | 2D | pc | [Prima](anteprime-ciclo-3/lago-2d-pc-prima.webp) | [Dopo](anteprime-ciclo-3/lago-2d-pc-dopo.webp) |
| Lago | 2D | telefono | [Prima](anteprime-ciclo-3/lago-2d-telefono-prima.webp) | [Dopo](anteprime-ciclo-3/lago-2d-telefono-dopo.webp) |
| Lago | 3D | pc | [Prima](anteprime-ciclo-3/lago-3d-pc-prima.webp) | [Dopo](anteprime-ciclo-3/lago-3d-pc-dopo.webp) |
| Lago | 3D | telefono | [Prima](anteprime-ciclo-3/lago-3d-telefono-prima.webp) | [Dopo](anteprime-ciclo-3/lago-3d-telefono-dopo.webp) |
| Alpi | 2D | pc | [Prima](anteprime-ciclo-3/alpi-2d-pc-prima.webp) | [Dopo](anteprime-ciclo-3/alpi-2d-pc-dopo.webp) |
| Alpi | 2D | telefono | [Prima](anteprime-ciclo-3/alpi-2d-telefono-prima.webp) | [Dopo](anteprime-ciclo-3/alpi-2d-telefono-dopo.webp) |
| Alpi | 3D | pc | [Prima](anteprime-ciclo-3/alpi-3d-pc-prima.webp) | [Dopo](anteprime-ciclo-3/alpi-3d-pc-dopo.webp) |
| Alpi | 3D | telefono | [Prima](anteprime-ciclo-3/alpi-3d-telefono-prima.webp) | [Dopo](anteprime-ciclo-3/alpi-3d-telefono-dopo.webp) |
| Venti | 2D | pc | [Prima](anteprime-ciclo-3/venti-2d-pc-prima.webp) | [Dopo](anteprime-ciclo-3/venti-2d-pc-dopo.webp) |
| Venti | 2D | telefono | [Prima](anteprime-ciclo-3/venti-2d-telefono-prima.webp) | [Dopo](anteprime-ciclo-3/venti-2d-telefono-dopo.webp) |
| Venti | 3D | pc | [Prima](anteprime-ciclo-3/venti-3d-pc-prima.webp) | [Dopo](anteprime-ciclo-3/venti-3d-pc-dopo.webp) |
| Venti | 3D | telefono | [Prima](anteprime-ciclo-3/venti-3d-telefono-prima.webp) | [Dopo](anteprime-ciclo-3/venti-3d-telefono-dopo.webp) |

## Situazioni di gioco

[acquisto](anteprime-ciclo-3/acquisto.webp) · [asta](anteprime-ciclo-3/asta.webp) · [carta](anteprime-ciclo-3/carta.webp) · [caserma](anteprime-ciclo-3/caserma.webp) · [catena scelta](anteprime-ciclo-3/catena-scelta.webp) · [copertina](anteprime-ciclo-3/copertina.webp) · [fine giri](anteprime-ciclo-3/fine-giri.webp) · [menu](anteprime-ciclo-3/menu.webp) · [otto giocatori](anteprime-ciclo-3/otto-giocatori.webp) · [progetti](anteprime-ciclo-3/progetti.webp) · [scambio aperto](anteprime-ciclo-3/scambio-aperto.webp) · [scambio](anteprime-ciclo-3/scambio.webp)

Le schermate di asta, scambio aperto, Caserma, otto giocatori, fine per giri, catena e carta usano gli stati salvati in tests/fixtures/ciclo3.

## Un turno in immagini

[turno 1 roll](anteprime-ciclo-3/turno-1-roll.webp) → [turno 2 buy](anteprime-ciclo-3/turno-2-buy.webp) → [turno 3 endTurn](anteprime-ciclo-3/turno-3-endTurn.webp) → [turno 4 roll](anteprime-ciclo-3/turno-4-roll.webp)

## Collaudo locale

- Partite automatiche in Chromium con interazione tramite pulsanti. Lago, Alpi e Venti con progetti e catene attivi fino al giro 15 sia su computer sia con profilo Pixel 7. Classica al giro 23 e otto giocatori al giro 27 su computer. Due telefoni simulati collegati al tavolo hanno effettuato almeno una mossa ciascuno.
- Prima della correzione della barra, 19 prove superate. Nella serie aggiuntiva, 9 superate e una cattura 3D di Venti scaduta sotto carico a 240 secondi. Ripetuta da sola con limite esteso, è terminata in circa 66 secondi. Questi tempi includono l'automazione e la codifica delle immagini.
- Dopo la correzione, 29 verifiche di interfaccia e acquisizione e 5 prove online locali superate. Le prove in rete usano BroadcastChannel. Le prove aggiuntive per le immagini sono state eseguite fuori dal repository.
- Build web e desktop completate. Peso iniziale gzip 210287 byte su 220000. Vite segnala blocchi JavaScript oltre 500 kB. Le immagini in docs sono escluse dalla build.
- Il controllo GitHub di 804e3be ha superato 836 test unitari e 80 prove browser. Le due prove online fallite sono state corrette in 9069524. Per il risultato aggiornato consultare i controlli della PR #105.
- Restano da verificare la versione nativa avviata su Mac, il collegamento fisico fra telefoni, la fluidità a 60/30 FPS e la revisione completa di tutte le modalità.

## Aggiornamento del 14 dicembre

Queste modifiche seguono la prima matrice. La galleria del 13 dicembre documenta il passaggio precedente.

| Area | Implementazione aggiunta | Verifica |
|---|---|---|
| G6b e G7 | Ritratti di turno, Caserma, eliminazione e vittoria. Reazioni del busto all'atterraggio, sguardo e contrappeso. Sigilli delle battute in entrambe le viste | personaggi.spec.ts, partita.spec.ts, cerimonia.spec.ts |
| G10 e G11 | Conseguenze ordinate per giro, opzioni con importi separati e spiegazione dei piani effettivamente seguiti dal computer per progetti e catene | interfaccia.spec.ts, stati.spec.ts |
| G12 e G13 | Percorso SVG generato dai collegamenti delle tappe, avversari e tre percorsi con suggerimento basato sullo stile. Confronto delle scelte in un worker | ciclo2.spec.ts, cerimonia.spec.ts |
| G14 | Filtri per tipo e giocatore, confronto fra due mosse e andamento di cassa e patrimonio | traguardi.spec.ts |
| G15 | Riepilogo personale per gli ospiti su telefono, podio illustrato e premi in sequenza | telefoni.spec.ts, cerimonia.spec.ts |
| G16 e G17 | Misure di geometrie, texture e chiamate di disegno nelle tre città. Con renderer in pausa si richiede un fotogramma tramite ridimensionamento | memoria3d.spec.ts, accessibilita.spec.ts |
| G18 e G19 | Revisione dei flussi di premiazione, allenamento e replay. Le prove precedenti restano consultabili sopra | Controlli della PR #105 |

Il test di durata apre dieci partite e torna alla configurazione dopo ciascuna. Le partite giocate fino alla fine sono quelle indicate nel collaudo del 13 dicembre. Le misure del renderer descrivono le risorse della scena, senza stimare i byte di memoria della GPU. Restano da certificare le prestazioni su dispositivi fisici, la lettura assistita e il confronto visivo completo di ogni finestra.

## Aggiornamento del 15 dicembre (Claude)

Verifica dei punti concordati: la logica del ciclo 3 che la guida chiedeva di collegare è ora nel gioco.

| Area | Cosa cambia | Verifica |
|---|---|---|
| L4 · Motore in background | Computer, previsione, alternative di scambio e indice del replay passano da `engineClient` | Tutte le prove nel browser |
| L5 e L6 · Suoni e vibrazioni | Suoni delle battute agli istanti di `paceStep`, tocco e pannelli; vibrazioni con impostazione solo dove il dispositivo vibra | Prove unitarie di suoni e vibrazioni |
| L7 · Vista privata | Riepilogo personale del telefono con offerta chiusa, obiettivo, prestito e carte | telefoni.spec.ts |
| L8 · Ripresa | Copia protetta, punto esatto nella schermata "Continua", tavolo con i telefoni riaperto entro 30 minuti | ciclo3.spec.ts |
| L9 · Profilo con QR | Pulsante nel profilo e link `#trasferisci=` con doppia conferma e anteprima | ciclo3.spec.ts |
| L10 · Rete | Avvisi di versione diversa e di troppe reazioni | online.spec.ts |
| L11 · Primo posto | Bonus di posto raddoppiato con i progetti, con la nota nella preparazione | impronte invariate |
| G3 · Icone | Traguardi, velocità e cielo usano il set SVG; immagine dei risultati con medaglie disegnate | condivisione.test.ts |
| Peso | Scambi, analisi della partita e studio del replay caricati quando servono: margine da 0,3 a 2,5 KB | npm run peso |

Prova con più telefoni fisici e app per Mac avviata: fatte da Matteo il 15 dicembre 2026, funzionano. Restano aperti, perché servono persone e dispositivi veri: lettura con lettore di schermo, zoom al 200% e 4K, fotogrammi al secondo su telefoni reali, giro finale di rifinitura visiva.
