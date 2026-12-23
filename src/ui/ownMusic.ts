// "La mia musica": il giocatore ascolta Spotify (o un'altra app) mentre gioca. La musica del gioco tace,
// restano gli effetti, e su iPhone il gioco non ferma più la musica delle altre app (audio.setOwnMusic).
// Qui non si usa nessuno strumento per sviluppatori di Spotify: le sue regole vietano i giochi, sia con
// l'account collegato sia con il lettore incorporato (docs/musica-esterna.md). C'è solo un link normale,
// che apre la playlist nell'app o nel sito del servizio. Si carica con la finestra delle impostazioni.
import { getLang, type Lang } from '../i18n';
import { DESKTOP } from './platform';

export const PREF_MUSIC_LINK = 'sdrogopoli-musica-link';
export const DEFAULT_MUSIC_LINK = 'https://open.spotify.com/';

const IT = {
  title: 'Che musica ascolti',
  game: 'Quella del gioco',
  inside: 'Dentro il gioco',
  own: 'La mia (Spotify o altra app)',
  help: 'La musica del gioco tace e restano gli effetti. Fai partire la tua da Spotify o da un’altra app, poi torna qui: il gioco non la ferma. Su iPhone, con l’interruttore silenzioso acceso, gli effetti non si sentono.',
  link: 'Link della tua playlist (facoltativo)',
  bad: 'Incolla un link completo, che comincia con https://',
  open: 'Apri la mia musica',
  mini: 'Mostra il mini lettore di Spotify',
};
type Text = keyof typeof IT;
const TEXTS: Record<Lang, Record<Text, string>> = {
  it: IT,
  en: {
    title: 'What you listen to',
    game: 'The game’s music',
    inside: 'Inside the game',
    own: 'My own (Spotify or another app)',
    help: 'The game’s music goes quiet and the sound effects stay. Start yours in Spotify or another app, then come back: the game won’t stop it. On iPhone, sound effects are muted while silent mode is on.',
    link: 'Link to your playlist (optional)',
    bad: 'Paste a full link that starts with https://',
    open: 'Open my music',
    mini: 'Show the Spotify mini player',
  },
  es: {
    title: 'Qué música escuchas',
    game: 'La del juego',
    inside: 'Dentro del juego',
    own: 'La mía (Spotify u otra app)',
    help: 'La música del juego se calla y quedan los efectos. Pon la tuya en Spotify o en otra app y vuelve aquí: el juego no la detiene. En iPhone, con el modo silencio activado, los efectos no se oyen.',
    link: 'Enlace de tu playlist (opcional)',
    bad: 'Pega un enlace completo que empiece por https://',
    open: 'Abrir mi música',
    mini: 'Mostrar el mini reproductor de Spotify',
  },
};
const tx = (key: Text): string => (TEXTS[getLang()] ?? IT)[key];

// Solo pagine web sicure: niente javascript:, data: o indirizzi con nome utente e password.
export function cleanMusicLink(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function savedMusicLink(): string {
  try {
    return cleanMusicLink(localStorage.getItem(PREF_MUSIC_LINK) ?? '') ?? '';
  } catch {
    return '';
  }
}

// Riquadro nelle impostazioni, scheda Audio. Il link salvato si scrive da fillOwnMusic, mai nell'HTML.
export function ownMusicHtml(own: boolean): string {
  const radio = (value: string, label: string, on: boolean) =>
    `<label class="check"><input type="radio" name="musicSource" value="${value}" ${on ? 'checked' : ''}> ${label}</label>`;
  return `<fieldset><legend>${tx('title')}</legend>${radio('game', tx(DESKTOP ? 'inside' : 'game'), !own)}${radio('own', tx('own'), own)}
      <div class="own-music" ${own ? '' : 'hidden'}>
        <p class="hint">${tx('help')}</p>
        ${DESKTOP ? `<button type="button" class="own-music-open" data-spotify>${tx('mini')}</button>` : `<label>${tx('link')} <input type="url" name="musicLink" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://open.spotify.com/playlist/…" aria-describedby="music-link-error"></label>
        <p class="hint" id="music-link-error" role="alert"></p>
        <a class="own-music-open" target="_blank" rel="noopener noreferrer">${tx('open')}</a>`}
      </div></fieldset>`;
}

export function fillOwnMusic(root: ParentNode): void {
  const link = savedMusicLink();
  const input = root.querySelector<HTMLInputElement>('[name=musicLink]');
  const open = root.querySelector<HTMLAnchorElement>('.own-music-open');
  if (input) input.value = link;
  if (open) open.href = link || DEFAULT_MUSIC_LINK;
}

// true se la modifica riguardava questo riquadro (e quindi è già stata gestita).
export function handleOwnMusic(input: HTMLInputElement, root: ParentNode, setOwn: (on: boolean) => void): boolean {
  if (input.name === 'musicSource') {
    const own = input.value === 'own';
    root.querySelector<HTMLElement>('.own-music')!.hidden = !own;
    setOwn(own);
    return true;
  }
  if (input.name !== 'musicLink') return false;
  const link = cleanMusicLink(input.value);
  const bad = !link && input.value.trim() !== '';
  input.setAttribute('aria-invalid', String(bad));
  root.querySelector('#music-link-error')!.textContent = bad ? tx('bad') : '';
  if (bad) return true; // resta valido l'ultimo link buono
  try {
    if (link) localStorage.setItem(PREF_MUSIC_LINK, link);
    else localStorage.removeItem(PREF_MUSIC_LINK);
  } catch {
    /* archiviazione non disponibile */
  }
  root.querySelector<HTMLAnchorElement>('.own-music-open')!.href = link ?? DEFAULT_MUSIC_LINK;
  return true;
}
