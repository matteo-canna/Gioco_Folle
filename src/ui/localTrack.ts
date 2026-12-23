// Brano personale nell'app per Mac: un file audio scelto dal computer, copiato nell'archivio locale
// dell'app (IndexedDB). Non fa parte del gioco, non va online e non viene mandato a nessuno.
// Pezzo caricato solo nell'app per Mac (import dinamico dietro DESKTOP), con i suoi testi.
import { getLang } from '../i18n';
import { audio } from './audio';

const copy = {
  it: { title: 'La tua canzone', none: 'Adesso suona la musica del gioco.', on: 'Adesso suona', pick: 'Scegli un file audio…', change: 'Cambia file…', game: 'Usa la musica del gioco', mine: 'Usa la tua canzone', remove: 'Rimuovi', bad: 'Questo file non si riesce a riprodurre.', full: 'Non è stato possibile salvare il file.', hint: 'Il file resta solo su questo Mac.' },
  en: { title: 'Your song', none: 'The game music is playing.', on: 'Now playing', pick: 'Choose an audio file…', change: 'Change file…', game: 'Use the game music', mine: 'Use your song', remove: 'Remove', bad: 'This file cannot be played.', full: 'The file could not be saved.', hint: 'The file stays on this Mac only.' },
  es: { title: 'Tu canción', none: 'Ahora suena la música del juego.', on: 'Ahora suena', pick: 'Elegir un archivo de audio…', change: 'Cambiar archivo…', game: 'Usar la música del juego', mine: 'Usar tu canción', remove: 'Quitar', bad: 'Este archivo no se puede reproducir.', full: 'No se ha podido guardar el archivo.', hint: 'El archivo se queda solo en este Mac.' },
};

interface Track { name: string; type: string; data: ArrayBuffer; active: boolean }

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('gioco-folle-brano', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('brano');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('brano', mode);
      const req = run(tx.objectStore('brano'));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onabort = tx.onerror = () => { open.result.close(); reject(tx.error); };
    };
  });
}
const read = () => store<Track | undefined>('readonly', (s) => s.get('uno'));
const write = (t: Track) => store('readwrite', (s) => s.put(t, 'uno'));

// Prepara il lettore; si rifiuta se il file non è audio riproducibile.
let url = '';
function player(track: Track): Promise<HTMLAudioElement> {
  const next = URL.createObjectURL(new Blob([track.data], { type: track.type }));
  return new Promise((resolve, reject) => {
    const song = new Audio();
    song.onloadedmetadata = () => {
      if (url) URL.revokeObjectURL(url);
      url = next;
      resolve(song);
    };
    song.onerror = () => { URL.revokeObjectURL(next); reject(new Error('audio')); };
    song.src = next;
  });
}

let current: Track | undefined;
// All'avvio dell'app: riprende il brano scelto, se c'è.
export async function restoreTrack(): Promise<void> {
  current = await read();
  if (current?.active) audio.setSong(await player(current));
}

export function mountTrackPanel(box: HTMLElement): void {
  const ui = copy[getLang()];
  const draw = (message = '') => {
    box.replaceChildren();
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string, parent: HTMLElement = box) => {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    };
    add('legend', ui.title);
    add('p', current?.active ? `${ui.on}: ${current.name}` : ui.none).setAttribute('role', 'status');
    const row = add('div', '');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px';
    const button = (text: string, run: () => Promise<void>) => {
      const b = add('button', text, row);
      b.type = 'button';
      b.onclick = () => void run().then(() => draw(), () => draw(ui.bad));
    };
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*,.mp3,.m4a,.wav,.aac';
    input.hidden = true;
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const track: Track = { name: file.name, type: file.type || 'audio/mpeg', data: await file.arrayBuffer(), active: true };
        const song = await player(track);
        current = track;
        audio.setSong(song);
        audio.unlock();
      } catch {
        return draw(ui.bad);
      }
      await write(current).then(() => draw(), () => draw(ui.full));
    };
    box.append(input);
    const pick = add('button', current ? ui.change : ui.pick, row);
    pick.type = 'button';
    pick.onclick = () => input.click();
    if (current) {
      const track = current;
      button(track.active ? ui.game : ui.mine, async () => {
        const active = !track.active;
        audio.setSong(active ? await player(track) : null);
        track.active = active;
        await write(track);
      });
      button(ui.remove, async () => {
        audio.setSong(null);
        current = undefined;
        await store('readwrite', (s) => s.delete('uno'));
      });
    }
    if (message) add('p', message).setAttribute('role', 'alert');
    add('p', ui.hint).className = 'hint';
  };
  // la scelta del file non è un'impostazione del modulo intorno
  box.oninput = (e) => e.stopPropagation();
  draw();
}
