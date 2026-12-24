# La mia musica (Spotify o un'altra app)

Richiesta di Matteo (23 dicembre 2026): collegare il proprio Spotify e sentire la musica dentro il gioco.

## Perché Spotify non suona dentro il gioco

Regole lette il 23 dicembre 2026:

- **Account collegato** (Web API e Web Playback SDK): la [Developer Policy](https://developer.spotify.com/policy),
  sezione III, dice "Do not create a game, including trivia quizzes". Inoltre un'app nuova accetta al
  massimo [5 utenti autorizzati a mano](https://developer.spotify.com/documentation/web-api/concepts/quota-modes)
  e per averne di più servono un'azienda registrata e 250.000 utenti attivi al mese.
- **Lettore incorporato** (Embed): i [Widget Terms](https://developer.spotify.com/documentation/embeds/terms),
  sezione IV, vietano di inserire contenuti di Spotify nelle funzioni di un gioco senza approvazione scritta
  di Spotify. La licenza vale inoltre solo per siti web, quindi non copre l'app per Mac.

Se Spotify dà un'approvazione scritta, si può riconsiderare il lettore incorporato sul sito.

## Che cosa fa il gioco

In Impostazioni, Audio, "Che musica ascolti": con "Spotify o un'altra app" la musica e il paesaggio sonoro del gioco tacciono,
gli effetti restano e un link normale apre la playlist nell'app o nel sito del servizio. Il gioco non usa
strumenti di Spotify, non legge che cosa suona e non lo comanda.

Su iPhone (Safari 17 e successivi) il gioco usava sempre la sessione audio `playback`, che ferma la musica
delle altre app. Con quella scelta usa `ambient`, che si mescola
([MDN](https://developer.mozilla.org/docs/Web/API/AudioSession/type)). In cambio l'interruttore silenzioso
spegne anche gli effetti.

Codice: `src/ui/ownMusic.ts` (caricato con le impostazioni), `AudioEngine.setOwnMusic`.
Chiavi: `sdrogopoli-musica-mia`, `sdrogopoli-musica-link`.

## Mini lettore nell'app per Mac

Matteo ha poi chiesto di comandare dal gioco l'app Spotify installata sul Mac. Si fa con AppleScript, il modo di
macOS per far parlare due app: l'app Spotify pubblica i suoi comandi (play, pausa, avanti, volume). Non servono
account, chiavi, Web API o SDK, e la musica la riproduce solo Spotify.

I [Developer Terms](https://developer.spotify.com/terms) valgono per la "Spotify Platform": strumenti, API e SDK
descritti sul sito per sviluppatori. I comandi AppleScript non risultano tra questi, ma Spotify non dice nemmeno in
modo esplicito che nei giochi vanno bene: è una nostra lettura, non un'approvazione. Per questo il mini lettore
resta gratuito, facoltativo, senza logo di Spotify e solo nell'app per Mac.
