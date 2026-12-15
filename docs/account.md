# Account dei giocatori

Più persone possono usare lo stesso dispositivo, ognuna con il suo account: personaggio, impostazioni
(lingua, volumi, sfondo, avvisi…), traguardi e carriera, campagna, specializzazioni, sfide, regole
salvate, velocità, vista, tabellone e tipo di partita scelti l'ultima volta.
Restano **in comune** sul dispositivo: partita in corso e partite salvate, campionato e torneo,
tabelloni disegnati, classifica, profili degli amici senza account, telefoni collegati.

Niente server e niente servizi esterni: tutto sta nell'archivio del browser (o dell'app per Mac).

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
- Test: `tests/account.test.ts`.
