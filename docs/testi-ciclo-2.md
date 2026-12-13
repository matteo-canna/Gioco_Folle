# Testi suggeriti per il ciclo 2 (per Codex)

Le chiavi sono proposte: Codex le aggiunge in `src/i18n/it.ts` (e `es.ts`, che `lingua.test` controlla)
e può cambiare le parole. La logica non mostra testi: restituisce id, codici e numeri. I parametri tra
graffe sono quelli che la logica fornisce. Soldi sempre con il simbolo Ƒ (foulbucks).

## Campagna (C2)

| Chiave | Testo italiano suggerito |
|---|---|
| `campaign.title` | Campagna |
| `campaign.chapter.lago` / `.alpi` / `.venti` | Capitolo 1: Il Lago · Capitolo 2: Il Passo Alpino · Capitolo 3: L'Isola dei Venti |
| `campaign.lesson.liquidita` | Tenere la cassa |
| `campaign.lesson.rendite` | Far rendere le vie |
| `campaign.lesson.pianificazione` | Costruire con un piano |
| `campaign.lesson.riserve` | Tenere da parte |
| `campaign.lesson.aste` | Vincere le aste giuste |
| `campaign.lesson.scambi` | Scambiare bene |
| `campaign.medal.bronzo` / `argento` / `oro` | Bronzo · Argento · Oro |
| `campaign.locked` | Completa {prev} per sbloccare |
| `campaign.branch` | Scegli una strada: le due tappe portano allo stesso punto |
| `campaign.resume` | Riprendi la tappa {stage} |
| `campaign.retry` | Rigioca |

Titoli delle tappe (`campaign.stage.<id>`):

| Id | Titolo | Id | Titolo | Id | Titolo |
|---|---|---|---|---|---|
| lago-1 | Primo giro al pontile | alpi-1 | Le prime baite | venti-1 | Il banditore del molo |
| lago-2 | Affitti sul lungolago | alpi-2 | Inverno lungo | venti-2 | Una stretta di mano |
| lago-3a | Il mercato coperto | alpi-3a | Il paese cresce | venti-3a | Due martellate |
| lago-3b | Il quartiere dei pescatori | alpi-3b | La stazione del passo | venti-3b | Il porticciolo |
| lago-4 | Acqua alta | alpi-4 | Due valli | venti-4 | Vento in poppa |
| lago-5 | Il re del lago | alpi-5 | In cima al passo | venti-5 | Padroni dell'isola |

Obiettivi (`campaign.goal.<kind>`), con i numeri della tappa:

| Kind | Testo |
|---|---|
| worth (any) | Arriva a un patrimonio di Ƒ {min} |
| worth (end) | Finisci con un patrimonio di almeno Ƒ {min} |
| cash (any) / (end) | Abbi Ƒ {min} in contanti · Finisci con Ƒ {min} in contanti |
| minCash | Non scendere mai sotto Ƒ {min} in contanti |
| rentReceived | Incassa Ƒ {min} di affitti |
| groups | Completa {count} quartieri |
| houses | Abbi {min} case sul tabellone (un palazzo vale 5) |
| built | Costruisci {min} case in tutto |
| auctionsWon | Vinci {min} aste |
| trades | Concludi {min} scambi |
| noMortgage | Finisci senza ipoteche |
| survive | Arriva alla fine senza fallire |
| win | Vinci la partita |
| project | Completa la fase {stage} del progetto {project} |
| chains | Porta a termine {min} catene di eventi |
| `campaign.limit` | Entro {rounds} giri |

## Progetti cittadini (C3)

| Chiave | Testo |
|---|---|
| `project.lago-pontile` | Pontile nuovo |
| `project.lago-mercato` | Mercato coperto |
| `project.lago-lungolago` | Lungolago illuminato |
| `project.alpi-stazione` | Stazione del passo |
| `project.alpi-viadotto` | Viadotto delle cascate |
| `project.alpi-rifugio` | Rifugio in quota |
| `project.venti-faro` | Faro di Punta Faro |
| `project.venti-darsena` | Darsena |
| `project.venti-terrazze` | Terrazze delle vigne |
| `project.phase` | Fase {stage} di 3: Ƒ {progress} su Ƒ {target} |
| `project.benefit.dividend` | Dividendo: Ƒ {amount} a ogni giro, diviso tra chi ha contribuito |
| `project.benefit.rentBonus` | Affitti del quartiere {group} +{percent}% |
| `project.contribute` | Contribuisci (da Ƒ {min} a Ƒ {max}) |
| `project.completed` | Completato |
| `log.project.contribute` | {name} mette Ƒ {amount} nel progetto {project} |
| `log.project.phase` | Il progetto {project} completa la fase {stage} |
| `log.project.dividend` | Dividendo del progetto {project}: Ƒ {amount} |
| `project.fairShare` | Primo giro della fase: puoi versare al massimo Ƒ {amount} (la tua parte) |

## Catene di eventi (C4)

`chain.<id>.title`, `.a`, `.b` (la logica fornisce `now`, `later.amount`, `later.delay` per scrivere i numeri).

| Id | Titolo | Scelta A | Scelta B |
|---|---|---|---|
| lago-foto-turisti | Fotografi in gita | Paghi Ƒ 60 per la mostra, fra 3 giri ne incassi 140 | Prendi Ƒ 20 subito |
| lago-multa-barche | Barche in divieto | Paghi Ƒ 40 per il molo, fra 2 giri 90 se hai una via della Darsena | Niente ora, fra 2 giri multa di 30 |
| lago-festa-pesce | Festa del pesce | Offri Ƒ 80, fra 2 giri 170 se hai una via dei Pescatori | Fra 1 giro Ƒ 25 |
| lago-banco-mercato | Un banco al mercatino | Paghi Ƒ 50, fra 3 giri 120 se hai una via delle Bancarelle | Prendi Ƒ 15 subito |
| alpi-legna-inverno | Legna per l'inverno | Paghi Ƒ 70, fra 3 giri ne risparmi 150 | Niente ora, fra 3 giri paghi 40 |
| alpi-latte-malga | Latte della malga | Paghi Ƒ 50, fra 2 giri 110 se hai una via della Malga | Prendi Ƒ 20 subito |
| alpi-frana-sentiero | Frana sul sentiero | Paghi Ƒ 90 per i lavori, fra 2 giri 160 se hai una via dei Cunicoli | Niente ora, fra 2 giri paghi 35 |
| alpi-manutenzione-funivia | Funivia in manutenzione | Paghi Ƒ 60, fra 3 giri 130 | Fra 1 giro Ƒ 20 |
| venti-carico-sale | Un carico di sale | Paghi Ƒ 60, fra 2 giri 130 se hai una via delle Saline | Prendi Ƒ 25 subito |
| venti-regata | La regata | Iscrivi una barca per Ƒ 40, fra 3 giri 100 | Niente ora, fra 2 giri paghi 25 |
| venti-festa-vendemmia | Festa della vendemmia | Offri Ƒ 80, fra 2 giri 170 se hai una via delle Vigne | Fra 1 giro Ƒ 25 |
| venti-molo-lavori | Lavori al molo | Paghi Ƒ 70, fra 3 giri 150 se hai una via del Porticciolo | Niente ora, fra 2 giri paghi 30 |

| Chiave | Testo |
|---|---|
| `chain.choose` | Scegli entro la fine del turno; altrimenti vale la scelta B |
| `chain.pending` | Fra {rounds} giri: {amount} |
| `log.chain.choice` | {name} sceglie: {option} |
| `log.chain.resolved` | Conseguenza di "{chain}" per {name}: {amount} |

## Previsione (C5)

| Chiave | Testo |
|---|---|
| `forecast.title` | Previsione della cassa |
| `forecast.band` | Fra {rounds} giri: tra Ƒ {p10} e Ƒ {p90} (più probabile Ƒ {p50}) |
| `forecast.deficit` | Rischio di restare senza soldi: {percent}% (in media Ƒ {amount} sotto zero) |
| `forecast.certain` | Al giro {round}: {amount} ({kind}) |
| `forecast.factor.rent` / `income` / `salary` / `tax` / `cards` / `jail` / `loan` / `chain` / `dividend` | Affitti da pagare · Affitti da incassare · Passaggi dal Via · Tasse · Carte · Caserma · Prestito · Catene · Dividendi |
| `forecast.stale` | Previsione da aggiornare |

## Piani dei computer (C6) e scambi (C7)

| Chiave | Testo |
|---|---|
| `plan.reason.reserveLow` | cassa sotto la riserva |
| `plan.reason.rivalThreat` | un rivale sta per prendere il progetto |
| `plan.reason.dividend` | il dividendo ripaga il contributo |
| `plan.reason.rentBonus` | ha vie nel quartiere che rende di più |
| `plan.reason.phaseCloses` | manca poco a chiudere la fase |
| `plan.reason.endNear` | la partita sta per finire |
| `plan.reason.chainValue` | la catena conviene |
| `trade.alt.title` | Alternative di scambio |
| `trade.alt.before` / `after` | Prima · Dopo |
| `trade.alt.mutual` | Conviene a entrambi |
| `trade.alt.stale` | La situazione è cambiata: proposta superata |

## Allenamento (C8)

| Chiave | Testo |
|---|---|
| `training.best` | Scelta migliore: {choice} (+Ƒ {edge} in media dopo {rounds} giri) |
| `training.unclear` | Le scelte si equivalgono: nessuna è chiaramente migliore |
| `training.hint` | Suggerimento {n} |
| `training.retry` | Riprova (una volta) |
| `exercise.<id>` | lago-chiudi-pescatori: Chiudere i Pescatori? · lago-casa-o-cassa: Una casa o la cassa? · lago-mercato-coperto: Finanziare il mercato? · lago-ipoteca: Ipotecare per respirare? · alpi-terza-casa: La terza casa · alpi-cima-cara: La Cima costa cara · alpi-stazione-riserva: Stazione o riserva? · alpi-bosco-o-cascate: Bosco o cascate? · venti-asta-saline: Asta alle Saline · venti-asta-inutile: Un'asta che non serve · venti-fermata: La fermata del traghetto · venti-porticciolo: Costruire al porticciolo |

## Specializzazioni (C9) e sfide (C10)

| Chiave | Testo |
|---|---|
| `spec.path.costruttore` / `negoziatore` / `amministratore` | Costruttore · Negoziatore · Amministratore |
| `spec.metric.built` | case costruite |
| `spec.metric.groups` | quartieri completati |
| `spec.metric.hotels` | palazzi |
| `spec.metric.trades` | scambi |
| `spec.metric.auctionsWon` | aste vinte |
| `spec.metric.fairTrades` | scambi equi |
| `spec.metric.noMortgageGames` | partite senza ipoteche |
| `spec.metric.cashFinish` | partite finite con cassa sana |
| `spec.metric.wins` / `games` | vittorie · partite |
| `spec.node` | Livello {tier}: {progress}/{target} {metric} |
| `challenge.title` | Sfida del giorno {day} (ciclo {cycle}) |
| `challenge.combo.<id>` | patrimonio-rapido: Patrimonio lampo · rendite-pure: Solo rendite · costruttore: Costruttore · aste-segrete: Aste segrete · mercante: Mercante · cassa-sana: Cassa sana · sopravvivenza: Sopravvivenza · quartieri: Due quartieri · senza-ipoteche: Senza ipoteche · vittoria-lampo: Vittoria lampo · mercato-ruota: Ruota del mercato · progetti: Progetti · catene: Catene |
| `challenge.record` | Record: {score} ({delta} rispetto al precedente) |
| `challenge.archive` | Sfide passate (allenamento, senza premio) |

## Replay (C11)

| Chiave | Testo |
|---|---|
| `replay.chapter.apertura` / `sviluppo` / `finale` | Apertura · Sviluppo · Finale |
| `replay.turn.leadChange` | Cambio in testa |
| `replay.turn.swing` | Grande cambiamento di patrimonio |
| `replay.turn.groupCompleted` | Quartiere completato |
| `replay.turn.bankrupt` | Fallimento |
| `replay.turn.bigRent` | Affitto pesante |
| `replay.turn.auctionWon` | Asta vinta |
| `replay.turn.trade` | Scambio |
| `replay.compare` | Se avessi fatto {alt}: Ƒ {delta} dopo {rounds} giri |

## Salvataggi (C12) e rete (C13)

| Codice | Testo |
|---|---|
| `save.ok` | Salvato |
| `save.recovered` | Il salvataggio era rovinato: ripristinata la copia precedente |
| `save.invalid` | File non valido |
| `save.quota` | Spazio pieno: il salvataggio di prima è rimasto com'era |
| `save.unavailable` | Salvataggio non disponibile (navigazione privata?) |
| `save.future` | Questi dati vengono da una versione più nuova del gioco: aggiorna per usarli |
| `save.unchanged` | Niente di nuovo da importare |
| `import.preview` | Verranno aggiunti: {games} partite, {stages} tappe, {attempts} prove di sfida |
| `import.conflict.keepMine` / `takeTheirs` / `merge` | resta il tuo · prende quello del file · si tiene il migliore |
| `net.version` (esiste) | anche contenuti diversi (mappe o carte) usano questo messaggio |

## Audio (C14-C15): eventi per l'interfaccia

Nessun testo: l'interfaccia chiama queste funzioni di `audio` (vedi `docs/contratti-ciclo-2.md`).

| Momento | Chiamata |
|---|---|
| cambio mappa | `audio.setScene(boardId)` (esistente) |
| ogni fotogramma o cambio di meteo/telecamera (anche 10 volte al secondo va bene: valori uguali non fanno nulla) | `audio.setEnvironment({ wind, rain, dayPhase, distance, x, z })` |
| dopo ogni azione | `audio.setMusicState(musicStateFor({ ...state, me }))` |
| cambio velocità o apertura/chiusura del replay | `audio.setPace(speed.factor, inReplay)` |
