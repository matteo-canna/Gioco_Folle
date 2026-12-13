# Testi suggeriti per il ciclo 3 (per Codex)

Le chiavi sono proposte: Codex le aggiunge in `src/i18n/it.ts`, `en.ts` e `es.ts` (`lingua.test` controlla che ci
siano in tutte) e può cambiare le parole. La logica non mostra testi: restituisce codici, id e numeri. I parametri
tra graffe sono quelli che la logica fornisce. Soldi sempre con il simbolo Ƒ.

## Ripresa della partita (L8)

`resumePoint(state)` dice dove si è fermata la partita.

| Chiave | Italiano | English | Español |
|---|---|---|---|
| `resume.title` | Riprendi la partita | Resume the game | Reanudar la partida |
| `resume.point.roll` | Tocca a {name} lanciare i dadi | {name} is about to roll | Le toca tirar a {name} |
| `resume.point.buy` | {name} sta decidendo se comprare | {name} is deciding whether to buy | {name} está decidiendo si compra |
| `resume.point.auction` | Asta in corso | Auction in progress | Subasta en curso |
| `resume.point.cardChoice` | Carta da scegliere | A card choice is waiting | Hay que elegir una carta |
| `resume.point.mortgageChoice` | Scelta sulle ipoteche in sospeso | A mortgage choice is waiting | Elección de hipotecas pendiente |
| `resume.point.trade` | Scambio in attesa di risposta | A trade is waiting for an answer | Un intercambio espera respuesta |
| `resume.point.chain` | Scelta di una catena in sospeso | A chain choice is waiting | Elección de cadena pendiente |
| `resume.point.debt` | {name} deve trovare i soldi | {name} needs to raise money | {name} tiene que conseguir dinero |
| `resume.point.endTurn` | Fine del turno di {name} | End of {name}'s turn | Fin del turno de {name} |
| `resume.point.gameOver` | Partita finita | Game over | Partida terminada |
| `resume.recovered` | Abbiamo ripreso l'ultimo salvataggio buono | We restored the last good save | Recuperamos el último guardado bueno |
| `resume.quota` | Spazio pieno: la partita non si salva più | Storage full: the game can no longer be saved | Espacio lleno: la partida ya no se guarda |

## Vibrazioni (L6)

| Chiave | Italiano | English | Español |
|---|---|---|---|
| `settings.haptics` | Vibrazioni | Vibration | Vibración |
| `settings.hapticsHelp` | Il telefono vibra quando tocca a te, all'acquisto, agli affitti alti e a fine partita | The phone vibrates on your turn, when you buy, on big rents and at the end | El teléfono vibra en tu turno, al comprar, con alquileres altos y al final |

## Telefono: vista privata (L7)

| Chiave | Italiano | English | Español |
|---|---|---|---|
| `phone.private.title` | Solo per te | Just for you | Solo para ti |
| `phone.private.goal` | Il tuo obiettivo segreto | Your secret goal | Tu objetivo secreto |
| `phone.private.forecast` | I tuoi soldi nei prossimi giri | Your money in the next rounds | Tu dinero en las próximas rondas |
| `phone.private.advice` | Il consiglio del banchiere | The banker's advice | El consejo del banquero |
| `phone.private.bid` | La tua offerta chiusa: Ƒ{amount} | Your sealed bid: Ƒ{amount} | Tu oferta cerrada: Ƒ{amount} |
| `screen.hiddenOnPhone` | Sul telefono di {name} | On {name}'s phone | En el teléfono de {name} |

## Profilo su un altro dispositivo (L9)

Codici di `TransferStatus.code`.

| Chiave | Italiano | English | Español |
|---|---|---|---|
| `transfer.title` | Porta il profilo su un altro dispositivo | Move your profile to another device | Lleva tu perfil a otro dispositivo |
| `transfer.scan` | Inquadra il codice con l'altro dispositivo | Scan the code with the other device | Escanea el código con el otro dispositivo |
| `transfer.waiting` | In attesa dell'altro dispositivo… | Waiting for the other device… | Esperando al otro dispositivo… |
| `transfer.connected` | Collegati. Confermi su tutti e due? | Connected. Confirm on both? | Conectados. ¿Confirmas en los dos? |
| `transfer.sent` | Profilo mandato: conferma sull'altro dispositivo | Profile sent: confirm on the other device | Perfil enviado: confirma en el otro dispositivo |
| `transfer.preview` | Arrivano {games} partite, {achievements} traguardi, {stages} tappe e {rules} regole salvate | Incoming: {games} games, {achievements} achievements, {stages} stages and {rules} saved rules | Llegan {games} partidas, {achievements} logros, {stages} etapas y {rules} reglas guardadas |
| `transfer.applied` | Fatto! Il profilo è su questo dispositivo | Done! The profile is on this device | ¡Hecho! El perfil está en este dispositivo |
| `transfer.nothingNew` | Niente di nuovo: era già tutto qui | Nothing new: it was all here already | Nada nuevo: ya estaba todo aquí |
| `transfer.declined` | Passaggio annullato | Transfer cancelled | Transferencia cancelada |
| `transfer.invalid` | I dati non si leggono: riprova | The data can't be read: try again | No se pueden leer los datos: inténtalo de nuevo |
| `transfer.future` | L'altro dispositivo ha un gioco più nuovo: aggiorna questo | The other device has a newer game: update this one | El otro dispositivo tiene un juego más nuevo: actualiza este |
| `transfer.timeout` | L'altro dispositivo non risponde | The other device is not answering | El otro dispositivo no responde |
| `transfer.versionMismatch` | Versioni diverse: ricaricate la pagina tutti e due | Different versions: reload the page on both | Versiones distintas: recargad la página en los dos |

## Rete (L10)

| Chiave | Italiano | English | Español |
|---|---|---|---|
| `net.oldVersion` | Il tuo gioco è più vecchio di quello del tavolo: ricarica la pagina | Your game is older than the table's: reload the page | Tu juego es más antiguo que el de la mesa: recarga la página |
| `net.hostOldVersion` | Chi ha creato il tavolo ha un gioco più vecchio: deve ricaricare la pagina | The table host has an older game: they need to reload | Quien creó la mesa tiene un juego más antiguo: debe recargar la página |
| `net.slowDown` | Piano con le reazioni: riprova fra {seconds} secondi | Easy on the reactions: try again in {seconds} seconds | Despacio con las reacciones: inténtalo en {seconds} segundos |

`net.oldVersion` e `net.hostOldVersion` vanno mostrati quando `GuestRoom.closedVerdict` è `guestOld` o `hostOld`
(il messaggio `bye` porta ancora la chiave `net.version`, che resta per le versioni di prima).

## Regole facoltative (L11)

Una riga nel riepilogo delle regole quando i progetti sono accesi e il bonus di posto è attivo
(vedi `bilanciamento-ciclo-3.md`).

| Chiave | Italiano | English | Español |
|---|---|---|---|
| `rules.seatBonusCity` | Con i progetti il bonus di posto raddoppia | With projects the seat bonus doubles | Con los proyectos, el bono de posición se duplica |
