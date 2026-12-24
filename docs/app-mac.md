# Gioco Folle! per Mac

Versione del gioco da installare sul proprio Mac, per giocare senza browser e senza internet.
È la stessa partita del sito, con queste differenze:

- niente gioco online (tavoli con gli amici): si gioca da 2 a 8 sullo stesso computer, anche contro il computer;
- partite, salvataggi e preferenze restano nell'app (separati da quelli del browser);
- i link esterni (crediti, "Segnala un problema") si aprono nel browser.

Funziona sui Mac con processore Intel e su quelli Apple (M1, M2…), da macOS 10.15 in poi.

## Scaricare l'app

Apri https://github.com/matteo-canna/Gioco_Folle/releases/tag/mac-latest e scarica `GiocoFolle.dmg`
(non serve un account GitHub). La release si aggiorna da sola a ogni modifica di `main`.

In alternativa, su GitHub **Actions** → **App per Mac**, nell'ultimo run verde di `main`, in **Artifacts**
c'è `gioco-folle-mac` (zip con il `.dmg` e l'app già pronta).

## Aggiornarla

L'app si aggiorna da sola a ogni avvio: nella schermata di caricamento controlla se online c'è una versione
più nuova e, se c'è, la scarica (la barra mostra i MB scaricati), la installa e riapre il gioco già aggiornato.
Senza rete, o se il controllo tarda più di qualche secondo, si gioca subito con la versione che c'è.
Se l'app non può sostituirsi (aperta dal DMG o da una cartella in sola lettura) compare invece in basso
"Aggiorna ora". Si può controllare anche a mano: **Impostazioni** → **Aggiornamento dell'app** →
**Cerca aggiornamenti** → **Aggiorna ora**.
La versione nuova arriva quando il workflow "App per Mac" finisce su `main` (circa 15 minuti dopo l'unione).
Se GitHub non trova un Mac libero e annulla la build, ci riprova da solo ogni 2 ore finché la release
`mac-latest` non è di nuovo dell'ultimo commit di `main`.

L'app scarica `GiocoFolle-mac.zip` dalla release `mac-latest`, si sostituisce (la versione vecchia torna al suo
posto se qualcosa va storto) e si riapre. Partite e preferenze restano. Il confronto è sul commit con cui è
stata costruita: un'app costruita a mano sul proprio Mac propone sempre l'aggiornamento.
L'app deve stare in una cartella in cui si può scrivere (di solito **Applicazioni**); le versioni installate
prima del 16 dicembre non hanno il pulsante e vanno sostituite a mano una volta.

## Installarla

1. Apri il `.dmg` e trascina **Gioco Folle!** nella cartella **Applicazioni**.
2. La prima volta il Mac dice che non può verificare lo sviluppatore (l'app non è firmata da Apple,
   perché serve un account a pagamento). Per aprirla:
   - **tasto destro** (o ctrl+clic) sull'app in Applicazioni → **Apri** → **Apri**;
   - se non c'è il pulsante "Apri" (macOS 15 Sequoia e successivi): **Impostazioni di Sistema** →
     **Privacy e sicurezza** → in fondo, accanto a "Gioco Folle!", **Apri comunque**.
3. Dalla seconda volta si apre normalmente, anche dal Launchpad o dal Dock.

Se il Mac dice che l'app "è danneggiata", nel Terminale:

```sh
xattr -dr com.apple.quarantine "/Applications/Gioco Folle!.app"
```

## Le mie canzoni

Il pulsante **Musica** nella barra della partita (o **Impostazioni** → **Audio**), scelta **Le mie canzoni**, apre un
lettore con i file musicali scelti dal computer (mp3, m4a, wav): elenco, pausa, avanti e indietro. Le canzoni
si susseguono da sole e, dove il Mac lo permette, rispondono ai tasti musica della tastiera. I file sono copiati
nell'archivio dell'app su quel Mac: non vanno online e non fanno parte del gioco (`src/ui/localTrack.ts`).

## Mini lettore di Spotify

Il pulsante **Musica** nella barra della partita (o **Impostazioni** → **Audio**), scelta **Spotify o un'altra app**, mostra un riquadro
che comanda l'app Spotify installata sullo stesso Mac: titolo e copertina, pausa, avanti, indietro, punto della
canzone, volume, casuale, ripeti e avvio di una playlist da un link. La musica esce da Spotify; quella del gioco
tace da sola e gli effetti restano. Il riquadro si sposta trascinando il titolo.

- La prima volta il Mac chiede se il gioco può controllare Spotify: serve **Consenti**. Se si è detto di no, si
  cambia in **Impostazioni di Sistema** → **Privacy e sicurezza** → **Automazione**. L'app non ha la firma Apple,
  quindi dopo un aggiornamento il Mac può chiederlo di nuovo.
- Come funziona: `src/ui/spotify.ts` chiama `spotify_command` (`src-tauri/src/spotify.rs`), che esegue
  `spotify.applescript` con `osascript`. Comandi e valori sono controllati prima. Perché non si usa l'account:
  `docs/musica-esterna.md`.

## Costruirla sul proprio Mac (facoltativo)

Servono Node 22 e Rust (https://rustup.rs). Dalla cartella del progetto:

```sh
npm ci
npm run mac         # apre l'app in prova, si aggiorna mentre si modifica il codice
npm run build:mac   # crea .app e .dmg in src-tauri/target/release/bundle/
```

## Come è fatta

- `src-tauri/`: l'app Tauri 2 (una finestra che mostra il gioco; i file del gioco sono dentro l'app).
- `npm run build:desktop` costruisce il gioco in `dist-desktop/` con `--mode desktop`:
  `src/ui/platform.ts` (`DESKTOP`) toglie il gioco online, il service worker e manda i link esterni al browser.
- `.github/workflows/mac.yml` costruisce l'app su un Mac di GitHub a ogni push su `main` e la pubblica nella release `mac-latest` (`GiocoFolle.dmg`, `GiocoFolle-mac.zip`, `versione.json`). Il numero di versione (es. 0.2.120) cresce da solo a ogni unione su `main` ed è lo stesso del sito: lo calcola `scripts/versione.ts` e `scripts/scrivi-versione.ts` lo scrive nei file dell'app prima della build.
- `src-tauri/src/update.rs` (controllo e installazione con `curl` e `ditto` di macOS) e `src/ui/desktopUpdate.ts` (pulsante e avviso, caricato solo nell'app).
- Se GitHub non ha Mac liberi il run resta in coda e dopo circa 15 minuti viene annullato ("not acquired by Runner"): basta rilanciarlo.
