# Account dei giocatori

Più persone possono usare lo stesso dispositivo, ognuna con il suo account: personaggio, impostazioni
(lingua, volumi, sfondo, avvisi…), traguardi e carriera, campagna, specializzazioni, sfide, regole
salvate, velocità, vista, tabellone e tipo di partita scelti l'ultima volta.
Restano **in comune** sul dispositivo: partita in corso e partite salvate, campionato e torneo,
tabelloni disegnati, classifica, profili degli amici senza account, telefoni collegati.

Niente server nostro e niente servizi da attivare: tutto sta nell'archivio del browser (o dell'app per
Mac), più una copia cifrata facoltativa sui relay Nostr pubblici (vedi sotto).

## Come si usa
- Nella schermata iniziale, sotto il titolo, c'è il pulsante dell'account (pedina e nome): apre la
  finestra degli account per entrare in un altro account, crearne uno nuovo, cambiare nome, mettere o
  togliere il PIN, eliminarlo.
- Con più di un account, all'apertura del gioco compare "Chi gioca?" (una volta per scheda).
- Il PIN (4-8 cifre, facoltativo) evita di entrare per sbaglio nell'account di un altro: è un lucchetto
  da tavolo, non una protezione di dati segreti. Si conserva solo la sua impronta SHA-256 con un sale.
  Con un PIN sull'account in uso, "Chi gioca?" non si chiude senza scegliere.
- Se un amico che giocava già con il suo nome (profili degli amici) crea un account con lo stesso nome,
  ritrova i suoi traguardi. Chi gioca a una partita con il nome di un account del dispositivo aggiorna
  i traguardi di quell'account.
- Al massimo 12 account per dispositivo.

## Come funziona
- `src/progression/accounts.ts` (nel pacchetto iniziale, piccolo): elenco degli account
  (`sdrogopoli-account`), chiavi che appartengono a ogni account (`ACCOUNT_KEYS`, con le copie `~prec`),
  pacchetti degli account non in uso (`sdrogopoli-account-dati:<id>`), `finishSwitch` all'avvio.
- L'account in uso tiene i suoi dati nelle chiavi di sempre: il resto del gioco non cambia.
- Cambiare account: i dati di chi esce vanno nel suo pacchetto, si segna chi entra, i dati di chi entra
  tornano nelle chiavi di sempre e il suo pacchetto si cancella; poi la pagina si ricarica. Se il gioco
  si chiude a metà, `finishSwitch` (in `src/ui/accountBoot.ts`, il primo modulo caricato) finisce il
  lavoro. Se lo spazio finisce, non cambia niente.
- `src/progression/accountOps.ts`, `src/ui/accountView.ts`, `src/i18n/accountTexts.ts` e
  `src/ui/styles/accounts.css` si caricano solo quando si apre la finestra.
- Il primo account nasce quando si apre la finestra (o all'avvio con più account), con i dati che ci
  sono già; prende il nome del proprietario (scritto alla prima partita finita) o resta "Il mio account".
- Test: `tests/account.test.ts` e `tests/account-rete.test.ts`.

## Copia in rete (stesso account e stessa partita su più dispositivi)
Scelta di Matteo il 16 dicembre: giocare sul telefono, spegnerlo e continuare la stessa partita
sull'iPad o su un altro telefono, con le proprie impostazioni, senza che il primo sia acceso.

- Quando si crea un account è attiva di serie ("Copia in rete…", si può togliere); per un account che
  c'è già: finestra degli account → "Gestisci" → "Attiva la copia in rete".
- Il gioco mostra il **codice dell'account** (20 caratteri, per esempio `93AAH-Q8T9H-5W5YZ-CH68Y`).
  Toccando "Ho salvato il codice" il portachiavi del telefono (iCloud, Google) propone di salvarlo
  insieme al nome; si può anche copiare o scrivere. "Mostra il codice" lo rivede.
- Su un altro dispositivo: finestra degli account → "Ho già un account: entra con il codice" → nome e
  codice. Arrivano preferenze, personaggio, carriera, PIN e la partita in corso ("Continua la partita").
- Poi è automatico: mentre si gioca la copia si rinnova ogni 30 secondi se qualcosa è cambiato, e subito
  quando il gioco va in secondo piano o il telefono si spegne; all'avvio, se in rete c'è una copia più
  recente fatta da un altro dispositivo, arriva da sola (solo nella schermata iniziale, mai a partita
  cominciata). Se qui c'era un'altra partita in corso, finisce tra le partite salvate.
- Come funziona (`src/net/cloudSave.ts`, `src/ui/cloudSync.ts`, caricati solo per chi ha la copia
  in rete): dal codice si ricavano una chiave per firmare (Nostr, schnorr secp256k1 con
  `@noble/secp256k1`) e una chiave AES-GCM. La copia (JSON compresso con gzip e cifrato) è un evento
  NIP-78 (kind 30078, tag `d` = `gioco-folle-account`) che ogni copia nuova sostituisce. Va su 6
  relay (`CLOUD_RELAYS`); si legge la copia più recente con firma valida. Senza codice nessuno la
  trova né la legge.
- Limiti: i relay sono gratuiti e senza garanzia (la copia va su più relay); chi perde il codice non
  recupera la copia in rete (resta l'account sul dispositivo); se si gioca senza rete su due dispositivi,
  vince la copia più recente e l'altra partita resta tra le partite salvate. Una partita lunghissima
  oltre 60 KB compressi viaggerebbe senza la partita in corso (in prova una partita intera sta sotto 3 KB).
- I relay non sono raggiungibili dal contenitore dove lavora Claude: provato con relay finti (test e
  browser con due dispositivi simulati), la prova con relay veri va fatta su due dispositivi veri.
