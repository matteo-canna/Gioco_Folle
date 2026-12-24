// Lettore delle canzoni del giocatore nell'app per Mac: file audio scelti dal computer e copiati
// nell'archivio locale dell'app (IndexedDB). Non fanno parte del gioco, non vanno online e non vengono
// mandati a nessuno. Pezzo caricato solo nell'app per Mac (import dinamico dietro DESKTOP), con i suoi testi.
import './styles/songs.css';
import { getLang } from '../i18n';
import { audio } from './audio';
import { toolIcon, type ToolIconName } from './mapTools';

const it = { title: 'Le mie canzoni', empty: 'Aggiungi i tuoi file musicali (mp3, m4a, wav) e ascoltali mentre giochi.', game: 'Adesso c’è la musica del gioco', playing: 'In ascolto', paused: 'In pausa', prev: 'Canzone precedente', play: 'Ascolta', pause: 'Pausa', next: 'Canzone successiva', list: 'Elenco delle canzoni', add: 'Aggiungi canzoni…', back: 'Torna alla musica del gioco', remove: 'Rimuovi', bad: 'Non si riesce a riprodurre', full: 'Non è stato possibile salvare', hint: 'I file restano solo su questo Mac.', close: 'Chiudi' };
const copy: Record<'it' | 'en' | 'es', typeof it> = {
  it,
  en: { title: 'My songs', empty: 'Add your own music files (mp3, m4a, wav) and listen while you play.', game: 'The game music is on', playing: 'Now playing', paused: 'Paused', prev: 'Previous song', play: 'Play', pause: 'Pause', next: 'Next song', list: 'Song list', add: 'Add songs…', back: 'Back to the game music', remove: 'Remove', bad: 'Cannot be played', full: 'Could not be saved', hint: 'The files stay on this Mac only.', close: 'Close' },
  es: { title: 'Mis canciones', empty: 'Añade tus archivos de música (mp3, m4a, wav) y escúchalos mientras juegas.', game: 'Ahora está la música del juego', playing: 'Sonando', paused: 'En pausa', prev: 'Canción anterior', play: 'Escuchar', pause: 'Pausa', next: 'Canción siguiente', list: 'Lista de canciones', add: 'Añadir canciones…', back: 'Volver a la música del juego', remove: 'Quitar', bad: 'No se puede reproducir', full: 'No se ha podido guardar', hint: 'Los archivos se quedan solo en este Mac.', close: 'Cerrar' },
};

export interface Song { id: string; name: string; type: string }
export interface Playlist { songs: Song[]; current: string | null; active: boolean }
// formato di prima, con una canzone sola
interface OldTrack { name: string; type: string; data: ArrayBuffer; active: boolean }

// La canzone accanto a quella indicata; dall'ultima si torna alla prima e viceversa.
export function neighbour(songs: readonly Song[], id: string | null, step: 1 | -1): Song | null {
  if (!songs.length) return null;
  const i = songs.findIndex((s) => s.id === id);
  if (i < 0) return songs[step === 1 ? 0 : songs.length - 1];
  return songs[(i + step + songs.length) % songs.length];
}

// Toglie una canzone; se era quella in ascolto tocca alla successiva (o alla musica del gioco).
export function without(list: Playlist, id: string): Playlist {
  const songs = list.songs.filter((s) => s.id !== id);
  const after = list.current === id ? neighbour(list.songs, id, 1) : null;
  const current = list.current !== id ? list.current : after && after.id !== id ? after.id : null;
  return { songs, current, active: list.active && current !== null };
}

// ---------- archivio ----------
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('gioco-folle-brano', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('brano');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('brano', mode);
      const req = run(tx.objectStore('brano'));
      tx.oncomplete = () => { open.result.close(); resolve(req ? req.result : undefined); };
      tx.onabort = tx.onerror = () => { open.result.close(); reject(tx.error); };
    };
  });
}
const LIST = 'lista';
const fileKey = (id: string) => 'file:' + id;
let list: Playlist = { songs: [], current: null, active: false };
const saveList = () => store('readwrite', (s) => s.put(list, LIST));

async function loadList(): Promise<void> {
  const saved = await store<Playlist | undefined>('readonly', (s) => s.get(LIST));
  if (saved) { list = saved; return; }
  // la canzone scelta con la versione di prima diventa la prima dell'elenco
  const old = await store<OldTrack | undefined>('readonly', (s) => s.get('uno'));
  if (!old) return;
  const next: Playlist = { songs: [{ id: 'uno', name: old.name, type: old.type }], current: 'uno', active: old.active };
  await store('readwrite', (s) => {
    s.put(old.data, fileKey('uno'));
    s.put(next, LIST);
    s.delete('uno');
  });
  list = next;
}

// ---------- riproduzione ----------
let url = '';
let player: HTMLAudioElement | null = null;
let ask = 0;
const views = new Set<() => void>();
const changed = () => {
  for (const draw of [...views]) draw();
  media();
};

// Aspetta che il file sia pronto; si rifiuta se non è audio riproducibile.
function ready(el: HTMLAudioElement, src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (ok: boolean) => {
      el.removeEventListener('loadedmetadata', good);
      el.removeEventListener('error', bad);
      if (ok) resolve();
      else reject(new Error('audio'));
    };
    const good = () => done(true);
    const bad = () => done(false);
    el.addEventListener('loadedmetadata', good);
    el.addEventListener('error', bad);
    el.src = src;
  });
}

// Prepara una canzone nel lettore. false: file illeggibile. null: nel frattempo ne è stata chiesta un'altra.
async function load(song: Song): Promise<boolean | null> {
  const mine = ++ask;
  const data = await store<ArrayBuffer | undefined>('readonly', (s) => s.get(fileKey(song.id))).catch(() => undefined);
  if (mine !== ask) return null;
  if (!data) return false;
  if (!player) {
    // un solo elemento audio per tutte le canzoni: si collega al volume del gioco una volta
    player = new Audio();
    player.addEventListener('ended', () => { if (list.active) void step(1); });
  }
  player.pause();
  const next = URL.createObjectURL(new Blob([data], { type: song.type }));
  const old = url;
  url = next;
  const ok = await ready(player, next).then(() => true, () => false);
  if (old) URL.revokeObjectURL(old);
  if (mine !== ask) return null;
  if (ok) {
    player.loop = list.songs.length === 1;
    audio.setSong(player);
  }
  return ok;
}

// Fa suonare questa canzone; se il file non va, prova le altre nella stessa direzione.
async function start(song: Song | null, dir: 1 | -1 = 1, play = true): Promise<void> {
  for (let tries = list.songs.length; song && tries > 0; tries--) {
    list = { ...list, current: song.id, active: true };
    const ok = await load(song);
    if (ok === null) return;
    if (ok) {
      if (play) {
        if (!audio.musicOn) audio.setMusic(true);
        audio.unlock();
      }
      changed();
      await saveList().catch(() => {});
      return;
    }
    song = neighbour(list.songs, song.id, dir);
  }
  useGameMusic();
}
const step = (dir: 1 | -1) => start(neighbour(list.songs, list.current, dir), dir);

export function useGameMusic(): void {
  ask++;
  list = { ...list, active: false };
  audio.setSong(null);
  changed();
  void saveList().catch(() => {});
}

export const songsActive = () => list.active;
// Scelta "Le mie canzoni" nelle impostazioni: riprende l'ultima ascoltata, se ce n'è una.
export async function useSongs(): Promise<void> {
  await restoreTrack().catch(() => {});
  if (!songOn()) await start(list.songs.find((s) => s.id === list.current) ?? list.songs[0] ?? null);
}

const songOn = () => list.active && audio.musicOn;
function toggle(): void {
  if (songOn()) { audio.setMusic(false); changed(); return; }
  if (list.active && player) { audio.setMusic(true); audio.unlock(); changed(); return; }
  void start(list.songs.find((s) => s.id === list.current) ?? list.songs[0] ?? null);
}

// Tasti musica della tastiera e centro di controllo del Mac.
function media(): void {
  const session = navigator.mediaSession;
  if (!session) return;
  const song = list.active ? list.songs.find((s) => s.id === list.current) : undefined;
  try {
    session.metadata = song ? new MediaMetadata({ title: label(song), artist: 'Gioco Folle!' }) : null;
    session.playbackState = song ? (audio.musicOn ? 'playing' : 'paused') : 'none';
    session.setActionHandler('play', song ? () => { if (!songOn()) toggle(); } : null);
    session.setActionHandler('pause', song ? () => { if (songOn()) toggle(); } : null);
    session.setActionHandler('nexttrack', song ? () => void step(1) : null);
    session.setActionHandler('previoustrack', song ? () => void step(-1) : null);
  } catch {
    /* comandi non supportati */
  }
}

async function addFiles(files: readonly File[]): Promise<{ bad: string[]; full: string[]; first: Song | null }> {
  const result: { bad: string[]; full: string[]; first: Song | null } = { bad: [], full: [], first: null };
  for (const file of files) {
    const probe = URL.createObjectURL(file);
    const tester = new Audio();
    tester.preload = 'metadata';
    const ok = await ready(tester, probe).then(() => true, () => false);
    tester.removeAttribute('src');
    URL.revokeObjectURL(probe);
    if (!ok) { result.bad.push(file.name); continue; }
    const song: Song = { id: crypto.randomUUID(), name: file.name, type: file.type || 'audio/mpeg' };
    try {
      const data = await file.arrayBuffer();
      // canzone ed elenco insieme: mai un file senza la sua riga o il contrario
      const songs = [...list.songs, song];
      await store('readwrite', (s) => {
        s.put(data, fileKey(song.id));
        s.put({ ...list, songs }, LIST);
      });
      list = { ...list, songs };
      result.first ??= song;
    } catch {
      result.full.push(file.name);
    }
  }
  if (player) player.loop = list.songs.length === 1;
  return result;
}

async function removeSong(id: string): Promise<void> {
  const wasCurrent = list.current === id;
  const wasActive = list.active;
  list = without(list, id);
  await store('readwrite', (s) => {
    s.delete(fileKey(id));
    s.put(list, LIST);
  });
  if (player) player.loop = list.songs.length === 1;
  if (!wasCurrent || !wasActive) return changed();
  if (list.active) await start(list.songs.find((s) => s.id === list.current) ?? null, 1, false);
  else useGameMusic();
}

// All'avvio dell'app: riprende l'ultima canzone ascoltata, se si usavano le proprie.
let restored: Promise<void> | null = null;
export function restoreTrack(): Promise<void> {
  return (restored ??= loadList().then(async () => {
    if (list.active) await start(list.songs.find((s) => s.id === list.current) ?? list.songs[0] ?? null, 1, false);
  }));
}

// ---------- pannello ----------
const label = (song: Song) => song.name.replace(/\.[a-z0-9]{2,4}$/i, '');

// inSettings: lì la musica del gioco si sceglie sopra, quindi il pulsante per tornarci non serve.
export function mountTrackPanel(box: HTMLElement, onChange: () => void = () => {}, inSettings = false): void {
  const ui = copy[getLang()];
  let message = '';
  let busy = false;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = '', cls = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  };
  const draw = () => {
    if (!box.isConnected) { views.delete(draw); return; }
    // dopo il ridisegno il focus resta sullo stesso comando
    const focus = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-key]')?.dataset.key;
    const scroll = box.querySelector('ol')?.scrollTop ?? 0;
    box.replaceChildren();
    make('legend', box, ui.title);
    const button = (parent: HTMLElement, key: string, text: string, run: () => void | Promise<unknown>, icon?: ToolIconName) => {
      const b = make('button', parent, icon ? '' : text);
      b.type = 'button';
      b.dataset.key = key;
      if (icon) { b.innerHTML = toolIcon(icon); b.setAttribute('aria-label', text); b.title = text; }
      b.onclick = () => { message = ''; void Promise.resolve(run()).catch(() => { message = ui.full; draw(); }).then(onChange); };
      return b;
    };
    const current = list.songs.find((s) => s.id === list.current);
    if (list.songs.length) {
      const now = make('div', box, '', 'songs-now');
      const status = make('p', now);
      status.setAttribute('role', 'status');
      make('span', status, list.active ? (audio.musicOn ? ui.playing : ui.paused) : audio.musicOn ? ui.game : ui.paused);
      if (list.active && current) make('strong', status, label(current));
      const keys = make('div', now, '', 'songs-keys');
      if (list.songs.length > 1) button(keys, 'prev', ui.prev, () => step(-1), 'backward');
      button(keys, 'play', songOn() ? ui.pause : ui.play, toggle, songOn() ? 'pause' : 'normale').classList.add('songs-play');
      if (list.songs.length > 1) button(keys, 'next', ui.next, () => step(1), 'veloce');
      const ol = make('ol', box);
      ol.setAttribute('aria-label', ui.list);
      for (const song of list.songs) {
        const row = make('li', ol);
        const pick = button(row, 'pick:' + song.id, label(song), () => start(song));
        if (list.active && song.id === list.current) pick.setAttribute('aria-current', 'true');
        button(row, 'del:' + song.id, `${ui.remove}: ${label(song)}`, () => removeSong(song.id), 'bin');
      }
      ol.scrollTop = scroll;
    } else make('p', box, ui.empty);
    const input = make('input', box);
    input.type = 'file';
    input.multiple = true;
    input.accept = 'audio/*,.mp3,.m4a,.wav,.aac';
    input.hidden = true;
    input.onchange = async () => {
      const files = [...(input.files ?? [])];
      if (!files.length) return;
      busy = true;
      message = '';
      draw();
      const { bad, full, first } = await addFiles(files);
      busy = false;
      message = [bad.length ? `${ui.bad}: ${bad.join(', ')}.` : '', full.length ? `${ui.full}: ${full.join(', ')}.` : ''].filter(Boolean).join(' ');
      // la prima aggiunta parte subito, senza interrompere una canzone già in ascolto
      if (first && !songOn()) await start(first);
      else changed();
      onChange();
    };
    const row = make('div', box, '', 'songs-row');
    button(row, 'add', ui.add, () => input.click()).disabled = busy;
    if (list.active && !inSettings) button(row, 'game', ui.back, useGameMusic);
    if (message) make('p', box, message).setAttribute('role', 'alert');
    make('p', box, ui.hint, 'hint');
    if (focus) (box.querySelector<HTMLElement>(`[data-key="${focus}"]`) ?? box.querySelector<HTMLElement>('[data-key=add]'))?.focus();
  };
  // la scelta dei file non è un'impostazione del modulo intorno
  box.oninput = (e) => e.stopPropagation();
  views.add(draw);
  draw();
  void restoreTrack().then(draw, draw);
}

// Finestra del lettore, aperta dal pulsante "Canzoni" durante la partita.
export function openSongs(onChange: () => void): void {
  document.querySelector('.songs-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'songs-dialog';
  dialog.setAttribute('aria-label', copy[getLang()].title);
  dialog.innerHTML = '<fieldset data-local-track></fieldset><form method="dialog"><button></button></form>';
  dialog.querySelector('form button')!.textContent = copy[getLang()].close;
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    dialog.remove();
    document.querySelector<HTMLElement>('[data-action=openSongs]')?.focus();
  });
  document.body.append(dialog);
  mountTrackPanel(dialog.querySelector<HTMLElement>('[data-local-track]')!, onChange);
  dialog.showModal();
}
