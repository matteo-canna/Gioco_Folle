// Mini lettore di Spotify nell'app per Mac: mostra la canzone dell'app Spotify aperta sullo stesso computer e la
// comanda (src-tauri/src/spotify.rs). La musica esce da Spotify, il gioco non la tocca e non si collega a nessun
// account. Pezzo caricato solo nell'app per Mac (import dinamico dietro DESKTOP), con i suoi testi.
import './styles/spotify.css';
import { getLang } from '../i18n';
import { LANG_EVENT } from './settings';
import { audio } from './audio';
import { toolIcon, type ToolIconName } from './mapTools';
import { PREF_MUSIC_LINK, savedMusicLink } from './ownMusic';

const it = {
  title: 'Spotify', move: 'Trascina per spostare', hide: 'Nascondi il lettore', wait: 'Cerco Spotify… Se il Mac chiede il permesso, premi Consenti.',
  off: 'Spotify è chiuso.', open: 'Apri Spotify', opening: 'Apro Spotify…', missing: 'Non trovo l’app Spotify su questo Mac.',
  denied: 'Il Mac non lascia comandare Spotify. In Privacy e sicurezza, Automazione, accendi Spotify sotto il nome del gioco.', privacy: 'Apri le impostazioni del Mac',
  error: 'Spotify non risponde, riprovo tra poco.', empty: 'Nessuna canzone scelta', prev: 'Canzone precedente', play: 'Ascolta', pause: 'Pausa', next: 'Canzone successiva',
  position: 'Punto della canzone', more: 'Altro', volume: 'Volume di Spotify', shuffle: 'Casuale', repeat: 'Ripeti',
  link: 'Link di una playlist o canzone', start: 'Avvia', bad: 'Incolla un link di Spotify: in Spotify apri i tre puntini, Condividi, Copia link.',
};
const copy: Record<'it' | 'en' | 'es', typeof it> = {
  it,
  en: {
    title: 'Spotify', move: 'Drag to move', hide: 'Hide the player', wait: 'Looking for Spotify… If your Mac asks for permission, press Allow.',
    off: 'Spotify is closed.', open: 'Open Spotify', opening: 'Opening Spotify…', missing: 'The Spotify app is not on this Mac.',
    denied: 'Your Mac is blocking control of Spotify. In Privacy & Security, Automation, turn on Spotify under the game’s name.', privacy: 'Open Mac settings',
    error: 'Spotify is not answering, trying again soon.', empty: 'No song selected', prev: 'Previous song', play: 'Play', pause: 'Pause', next: 'Next song',
    position: 'Position in the song', more: 'More', volume: 'Spotify volume', shuffle: 'Shuffle', repeat: 'Repeat',
    link: 'Link to a playlist or song', start: 'Play it', bad: 'Paste a Spotify link: in Spotify open the three dots, Share, Copy link.',
  },
  es: {
    title: 'Spotify', move: 'Arrastra para mover', hide: 'Ocultar el reproductor', wait: 'Busco Spotify… Si el Mac pide permiso, pulsa Permitir.',
    off: 'Spotify está cerrado.', open: 'Abrir Spotify', opening: 'Abro Spotify…', missing: 'No encuentro la app Spotify en este Mac.',
    denied: 'El Mac no deja controlar Spotify. En Privacidad y seguridad, Automatización, activa Spotify bajo el nombre del juego.', privacy: 'Abrir los ajustes del Mac',
    error: 'Spotify no responde, lo intento de nuevo pronto.', empty: 'Ninguna canción elegida', prev: 'Canción anterior', play: 'Escuchar', pause: 'Pausa', next: 'Canción siguiente',
    position: 'Punto de la canción', more: 'Más', volume: 'Volumen de Spotify', shuffle: 'Aleatorio', repeat: 'Repetir',
    link: 'Enlace de una playlist o canción', start: 'Iniciar', bad: 'Pega un enlace de Spotify: en Spotify abre los tres puntos, Compartir, Copiar enlace.',
  },
};

export interface Track { playing: boolean; title: string; artist: string; cover: string; length: number; position: number; volume: number; shuffle: boolean; repeat: boolean }
export type Answer = 'wait' | 'off' | 'missing' | 'denied' | 'error' | Track;

// La risposta di src-tauri/src/spotify.applescript.
export function readAnswer(raw: unknown): Answer {
  if (raw === 'off' || raw === 'missing' || raw === 'denied') return raw;
  const f = typeof raw === 'string' ? raw.split('\u001f') : [];
  if (f.length !== 9 || !['playing', 'paused', 'stopped'].includes(f[0])) return 'error';
  const number = (text: string) => Math.max(0, Number(text) || 0);
  return {
    playing: f[0] === 'playing', title: f[1], artist: f[2], cover: /^https:\/\//.test(f[3]) ? f[3] : '',
    length: number(f[4]), position: number(f[5]), volume: Math.min(100, number(f[6])), shuffle: f[7] === '1', repeat: f[8] === '1',
  };
}

// Da un link copiato in Spotify all'indirizzo che capisce l'app. null: non è un link di Spotify.
export function spotifyUri(raw: string): string | null {
  const text = raw.trim();
  const kind = '(track|album|playlist|artist|episode|show)';
  const m = new RegExp(`^spotify:${kind}:([A-Za-z0-9]+)$`).exec(text)
    ?? new RegExp(`^https://open\\.spotify\\.com/(?:intl-[a-z-]+/)?${kind}/([A-Za-z0-9]+)/?(?:[?#].*)?$`, 'i').exec(text);
  return m ? `spotify:${m[1].toLowerCase()}:${m[2]}` : null;
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const PREF_SHOWN = 'sdrogopoli-spotify';
const PREF_PLACE = 'sdrogopoli-spotify-posto';
const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* archiviazione non disponibile */ } };
const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

// ---------- dialogo con l'app Spotify ----------
let answer: Answer = 'wait';
let busy = false;
let silent = 0; // secondi senza risposta: di solito il Mac sta aspettando il permesso
let opening = 0;
let age = 0;
let linked = false; // la musica del gioco tace perché suona Spotify
let onChange: () => void = () => {};
const queue: [string, string][] = [];

type Invoke = (cmd: string, args: Record<string, unknown>) => Promise<unknown>;
async function ask(action: string, value = ''): Promise<void> {
  // una domanda alla volta; un comando dato nel frattempo aspetta il suo turno
  if (busy) {
    if (action === 'status') return;
    const last = queue[queue.length - 1];
    if (last?.[0] === action && value) last[1] = value;
    else if (queue.length < 6) queue.push([action, value]);
    return;
  }
  busy = true;
  const call = (window as unknown as { __TAURI__?: { core?: { invoke?: Invoke } } }).__TAURI__?.core?.invoke;
  const raw = call ? await call('spotify_command', { action, value }).catch(() => 'error') : 'missing';
  busy = false;
  silent = 0;
  if (action !== 'privacy') take(readAnswer(raw));
  const next = queue.shift();
  if (next) void ask(...next);
}

function take(now: Answer): void {
  const before = typeof answer === 'object' && answer.playing;
  answer = now;
  age = 0;
  if (typeof now === 'object') opening = 0;
  // quando parte Spotify la musica del gioco tace; gli effetti restano
  if (typeof now === 'object' && now.playing && !before) {
    linked = true;
    if (!audio.ownMusic) { audio.setOwnMusic(true); onChange(); }
  }
  draw();
}

function tick(): void {
  // chi riaccende la musica del gioco non vuole più quella di Spotify
  if (linked && !audio.ownMusic) {
    linked = false;
    if (typeof answer === 'object' && answer.playing) void ask('pause');
  }
  if (busy) silent++;
  if (!box) return;
  age++;
  if (opening) opening--;
  if (typeof answer === 'object' && answer.playing) answer.position = Math.min(answer.length, answer.position + 1);
  draw();
  if (age >= (opening ? 1 : 3) && !document.hidden) void ask('status');
}

// ---------- riquadro ----------
let box: HTMLElement | null = null;
let draw: () => void = () => {};
let more = false;

function build(): void {
  const ui = copy[getLang()];
  const root = document.createElement('section');
  root.className = 'spotify';
  root.setAttribute('aria-label', ui.title);
  root.innerHTML = `
    <header title="${ui.move}"><strong>${ui.title}</strong><button type="button" data-k="hide" aria-label="${ui.hide}" title="${ui.hide}">×</button></header>
    <div class="spotify-say"><p role="status"></p><button type="button" data-k="fix"></button></div>
    <div class="spotify-on">
      <div class="spotify-song"><img alt="" referrerpolicy="no-referrer"><p><b></b><span></span></p></div>
      <div class="spotify-time"><span></span><input type="range" min="0" step="1" data-k="seek" aria-label="${ui.position}"><span></span></div>
      <div class="spotify-keys"><button type="button" data-k="previous"></button><button type="button" data-k="toggle"></button><button type="button" data-k="next"></button>
        <button type="button" data-k="more" aria-expanded="false">${ui.more}</button></div>
      <div class="spotify-more">
        <label>${ui.volume}<input type="range" min="0" max="100" step="5" data-k="volume"></label>
        <div class="spotify-modes"><button type="button" data-k="shuffle">${ui.shuffle}</button><button type="button" data-k="repeat">${ui.repeat}</button></div>
        <form novalidate><label>${ui.link}<input type="url" name="spotify-link" autocomplete="off" spellcheck="false" placeholder="https://open.spotify.com/playlist/…" aria-describedby="spotify-bad"></label>
          <button type="submit">${ui.start}</button><p id="spotify-bad" role="alert"></p></form>
      </div>
    </div>`;
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const key = <T extends HTMLElement = HTMLButtonElement>(name: string) => $<T>(`[data-k=${name}]`);
  const icon = (b: HTMLButtonElement, name: ToolIconName, label: string) => {
    if (b.title === label) return;
    b.innerHTML = toolIcon(name);
    b.title = label;
    b.setAttribute('aria-label', label);
  };
  icon(key('previous'), 'backward', ui.prev);
  icon(key('next'), 'veloce', ui.next);
  const status = $('.spotify-say p'), fix = key('fix');
  const cover = $<HTMLImageElement>('img'), [from, to] = root.querySelectorAll('.spotify-time span');
  const seek = key<HTMLInputElement>('seek'), volume = key<HTMLInputElement>('volume');
  const link = $<HTMLInputElement>('[name=spotify-link]'), bad = $('#spotify-bad');
  const put = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
  cover.onerror = () => { cover.hidden = true; };
  link.value = savedMusicLink();

  // un cursore che si sta muovendo non torna indietro da solo
  const held = new Set<HTMLInputElement>();
  for (const range of [seek, volume]) {
    range.oninput = () => { held.add(range); if (range === seek) put(from, clock(Number(seek.value))); };
    range.onchange = () => {
      const value = Number(range.value);
      if (typeof answer === 'object') answer[range === seek ? 'position' : 'volume'] = value;
      held.delete(range);
      void ask(range.dataset.k!, range.value);
    };
  }

  draw = () => {
    const track = typeof answer === 'object' ? answer : null;
    $('.spotify-on').hidden = !track;
    $('.spotify-say').hidden = !!track;
    if (typeof answer === 'string') {
      const waiting = opening > 0 && answer !== 'missing' && answer !== 'denied';
      const asking = silent > 2;
      put(status, asking ? ui.wait : waiting ? ui.opening : ui[answer]);
      const action = asking ? '' : answer === 'off' && !waiting ? ui.open : answer === 'denied' ? ui.privacy : '';
      put(fix, action);
      fix.hidden = !action;
      return;
    }
    const now = answer;
    put($('.spotify-song b'), now.title || ui.empty);
    put($('.spotify-song span'), now.artist);
    if (cover.dataset.src !== now.cover) {
      cover.dataset.src = now.cover;
      cover.hidden = !now.cover;
      if (now.cover) cover.src = now.cover;
      else cover.removeAttribute('src');
    }
    if (!held.has(seek)) {
      seek.max = String(now.length || 1);
      seek.value = String(now.position);
      put(from, clock(now.position));
    }
    seek.disabled = !now.length;
    seek.setAttribute('aria-valuetext', clock(Number(seek.value)));
    put(to, clock(now.length));
    icon(key('toggle'), now.playing ? 'pause' : 'normale', now.playing ? ui.pause : ui.play);
    if (!held.has(volume)) volume.value = String(now.volume);
    key('shuffle').setAttribute('aria-pressed', String(now.shuffle));
    key('repeat').setAttribute('aria-pressed', String(now.repeat));
    key('more').setAttribute('aria-expanded', String(more));
    $('.spotify-more').hidden = !more;
  };

  root.addEventListener('click', (e) => {
    const k = (e.target as Element).closest<HTMLButtonElement>('button[data-k]')?.dataset.k;
    if (!k) return;
    if (k === 'hide') { hide(); return; }
    if (k === 'more') { more = !more; draw(); return; }
    if (k === 'fix') {
      if (answer === 'off') { opening = 20; draw(); void ask('open'); }
      else void ask('privacy');
      return;
    }
    if (typeof answer === 'object') {
      // il pulsante risponde subito, poi Spotify conferma
      if (k === 'shuffle' || k === 'repeat') answer[k] = !answer[k];
    }
    draw();
    void ask(k);
  });
  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const uri = spotifyUri(link.value);
    put(bad, uri ? '' : ui.bad);
    link.setAttribute('aria-invalid', String(!uri));
    if (!uri) return;
    if (link.value.trim().startsWith('https://')) save(PREF_MUSIC_LINK, link.value.trim());
    void ask('link', uri);
  });
  // i tasti usati qui non sono scorciatoie della partita
  root.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || (e.target as Element).tagName === 'INPUT') e.stopPropagation(); });

  // si sposta trascinando il titolo; resta sempre dentro la finestra
  const head = $('header');
  head.onpointerdown = (e) => {
    if (e.button || (e.target as Element).closest('button')) return;
    const r = root.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = r.bottom - e.clientY;
    head.setPointerCapture(e.pointerId);
    head.onpointermove = (m) => place(m.clientX - dx, innerHeight - m.clientY - dy);
    head.onpointerup = head.onpointercancel = () => {
      head.onpointermove = null;
      save(PREF_PLACE, `${parseFloat(root.style.left)},${parseFloat(root.style.bottom)}`);
    };
  };
  box?.remove();
  box = root;
  document.body.append(root);
  draw();
  settle();
}

function place(left: number, bottom: number): void {
  if (!box) return;
  const clamp = (value: number, max: number) => Math.round(Math.min(Math.max(value, 8), Math.max(8, max - 8)));
  box.style.left = clamp(left, innerWidth - box.offsetWidth) + 'px';
  box.style.bottom = clamp(bottom, innerHeight - box.offsetHeight) + 'px';
}
function settle(): void {
  const [left, bottom] = (load(PREF_PLACE) ?? '').split(',').map(Number);
  if (Number.isFinite(left) && Number.isFinite(bottom)) place(left, bottom);
}

let timer = 0;
export function showSpotify(change: () => void = onChange): void {
  onChange = change;
  save(PREF_SHOWN, '1');
  if (!timer) {
    timer = window.setInterval(tick, 1000);
    window.addEventListener('resize', settle);
    window.addEventListener(LANG_EVENT, () => { if (box) build(); });
  }
  if (!box) build();
  void ask('status');
}

// Nasconde solo il riquadro: la musica continua in Spotify.
function hide(): void {
  save(PREF_SHOWN, '0');
  box?.remove();
  box = null;
  draw = () => {};
  document.querySelector<HTMLElement>('[data-action=spotify]')?.focus();
}

export function toggleSpotify(change: () => void): void {
  if (box) hide();
  else showSpotify(change);
}

// All'avvio dell'app torna com'era.
export function restoreSpotify(change: () => void): void {
  if (load(PREF_SHOWN) === '1') showSpotify(change);
}
