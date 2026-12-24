// "La mia musica": il giocatore ascolta Spotify (o un'altra app) mentre gioca. La musica del gioco tace,
// restano gli effetti, e su iPhone il gioco non ferma più la musica delle altre app (audio.setOwnMusic).
// Qui non si usa nessuno strumento per sviluppatori di Spotify: le sue regole vietano i giochi, sia con
// l'account collegato sia con il lettore incorporato (docs/musica-esterna.md). C'è solo un link normale,
// che apre la playlist nell'app o nel sito del servizio. Si carica con la finestra delle impostazioni.
import { audio } from './audio';
import { getLang, type Lang } from '../i18n';
import { DESKTOP } from './platform';

export const PREF_MUSIC_LINK = 'sdrogopoli-musica-link';
export const DEFAULT_MUSIC_LINK = 'https://open.spotify.com/';

const IT = {
  title: 'Che musica ascolti',
  game: 'Musica del gioco',
  songs: 'Le mie canzoni',
  own: 'Spotify o un’altra app',
  help: 'La musica del gioco tace, gli effetti restano. Fai partire la tua da Spotify o da un’altra app e torna qui: il gioco non la ferma.',
  silent: 'Con l’interruttore silenzioso acceso, su iPhone non si sentono gli effetti.',
  link: 'Link della tua playlist (facoltativo)',
  bad: 'Incolla un link completo, che comincia con https://',
  open: 'Apri Spotify',
  openLink: 'Apri la mia playlist',
  mini: 'Mostra i comandi di Spotify',
  miniHelp: 'La musica del gioco tace, gli effetti restano. I comandi compaiono sopra il gioco: canzone, pausa, avanti, indietro.',
};
type Text = keyof typeof IT;
const TEXTS: Record<Lang, Record<Text, string>> = {
  it: IT,
  en: {
    title: 'What you listen to',
    game: 'Game music',
    songs: 'My songs',
    own: 'Spotify or another app',
    help: 'The game’s music goes quiet, the sound effects stay. Start yours in Spotify or another app, then come back: the game won’t stop it.',
    silent: 'On iPhone, sound effects are muted while silent mode is on.',
    link: 'Link to your playlist (optional)',
    bad: 'Paste a full link that starts with https://',
    open: 'Open Spotify',
    openLink: 'Open my playlist',
    mini: 'Show the Spotify controls',
    miniHelp: 'The game’s music goes quiet, the sound effects stay. The controls appear over the game: song, pause, next, previous.',
  },
  es: {
    title: 'Qué música escuchas',
    game: 'Música del juego',
    songs: 'Mis canciones',
    own: 'Spotify u otra app',
    help: 'La música del juego se calla, los efectos siguen. Pon la tuya en Spotify o en otra app y vuelve aquí: el juego no la detiene.',
    silent: 'En iPhone, con el modo silencio activado, los efectos no se oyen.',
    link: 'Enlace de tu playlist (opcional)',
    bad: 'Pega un enlace completo que empiece por https://',
    open: 'Abrir Spotify',
    openLink: 'Abrir mi playlist',
    mini: 'Mostrar los mandos de Spotify',
    miniHelp: 'La música del juego se calla, los efectos siguen. Los mandos aparecen sobre el juego: canción, pausa, siguiente, anterior.',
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

export type MusicSource = 'game' | 'songs' | 'own';

// Riquadro nelle impostazioni, scheda Audio: una scelta sola, e sotto compare solo quello che le serve.
// Le canzoni dal computer ci sono solo nell'app per Mac. Il link salvato si scrive da fillOwnMusic, mai nell'HTML.
export function ownMusicHtml(source: MusicSource): string {
  const radio = (value: MusicSource) =>
    `<label class="check"><input type="radio" name="musicSource" value="${value}" ${value === source ? 'checked' : ''}> ${tx(value)}</label>`;
  const iphone = typeof navigator !== 'undefined' && /iPhone|iPad/.test(navigator.userAgent);
  return `<fieldset><legend>${tx('title')}</legend>${radio('game')}${DESKTOP ? radio('songs') : ''}${radio('own')}
      <div class="own-music" ${source === 'own' ? '' : 'hidden'}>
        <p class="hint">${tx(DESKTOP ? 'miniHelp' : 'help')}${!DESKTOP && iphone ? ` ${tx('silent')}` : ''}</p>
        ${DESKTOP ? `<button type="button" class="own-music-open" data-spotify>${tx('mini')}</button>` : `<label>${tx('link')} <input type="url" name="musicLink" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://open.spotify.com/playlist/…" aria-describedby="music-link-error"></label>
        <p class="hint" id="music-link-error" role="alert"></p>
        <a class="own-music-open" target="_blank" rel="noopener noreferrer"></a>`}
      </div></fieldset>
      ${DESKTOP ? `<fieldset data-local-track ${source === 'songs' ? '' : 'hidden'}></fieldset>` : ''}`;
}

// Che cosa si ascolta adesso: solo l'app per Mac ha anche le canzoni del giocatore.
export async function currentMusicSource(): Promise<MusicSource> {
  if (audio.ownMusic) return 'own';
  if (!DESKTOP) return 'game';
  const m = await import('./localTrack');
  await m.restoreTrack().catch(() => {});
  return m.songsActive() ? 'songs' : 'game';
}

// Una sola musica per volta: chi suonava prima si ferma.
export async function applyMusicSource(source: MusicSource): Promise<void> {
  if ((source === 'own') !== audio.ownMusic) audio.setOwnMusic(source === 'own');
  if (!DESKTOP || source === 'own') return;
  const m = await import('./localTrack');
  if (source === 'songs') await m.useSongs();
  else m.useGameMusic();
}

// Mostra solo il riquadro della scelta fatta; il volume della musica serve quando suona nel gioco.
export function showMusicSource(root: ParentNode, source: MusicSource): void {
  const show = (selector: string, on: boolean) => {
    const el = root.querySelector<HTMLElement>(selector);
    if (el) el.hidden = !on;
  };
  const radio = root.querySelector<HTMLInputElement>(`[name=musicSource][value=${source}]`);
  if (radio) radio.checked = true;
  show('.own-music', source === 'own');
  show('[data-local-track]', source === 'songs');
  show('[data-music-volume]', source !== 'own');
}

function setOpenLink(root: ParentNode, link: string | null): void {
  const open = root.querySelector<HTMLAnchorElement>('a.own-music-open');
  if (!open) return;
  open.href = link || DEFAULT_MUSIC_LINK;
  open.textContent = tx(link ? 'openLink' : 'open');
}

export function fillOwnMusic(root: ParentNode): void {
  const link = savedMusicLink();
  const input = root.querySelector<HTMLInputElement>('[name=musicLink]');
  if (input) input.value = link;
  setOpenLink(root, link);
}

// true se la modifica riguardava questo riquadro (e quindi è già stata gestita).
export function handleOwnMusic(input: HTMLInputElement, root: ParentNode, choose: (source: MusicSource) => void): boolean {
  if (input.name === 'musicSource') {
    showMusicSource(root, input.value as MusicSource);
    choose(input.value as MusicSource);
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
  setOpenLink(root, link);
  return true;
}
