// Finestra "Musica" della partita nell'app per Mac: un pulsante solo nella barra, con la stessa scelta
// delle impostazioni (musica del gioco, canzoni proprie, Spotify). Pezzo caricato solo quando si apre.
import { getLang } from '../i18n';
import { audio } from './audio';
import { mountTrackPanel } from './localTrack';
import { applyMusicSource, currentMusicSource, ownMusicHtml, showMusicSource, type MusicSource } from './ownMusic';

const TEXT = {
  it: { title: 'Musica', off: 'Spegni la musica', on: 'Accendi la musica', close: 'Chiudi' },
  en: { title: 'Music', off: 'Turn the music off', on: 'Turn the music on', close: 'Close' },
  es: { title: 'Música', off: 'Apagar la música', on: 'Encender la música', close: 'Cerrar' },
};

export async function openMusic(onChange: () => void): Promise<void> {
  document.querySelector('.songs-dialog')?.remove();
  const ui = TEXT[getLang()];
  let source: MusicSource = await currentMusicSource();
  const dialog = document.createElement('dialog');
  dialog.className = 'songs-dialog';
  dialog.setAttribute('aria-label', ui.title);
  dialog.innerHTML = `${ownMusicHtml(source)}
    <button type="button" class="music-switch" data-music-switch></button>
    <form method="dialog"><button>${ui.close}</button></form>`;
  const toggle = dialog.querySelector<HTMLButtonElement>('[data-music-switch]')!;
  const sync = () => {
    showMusicSource(dialog, source);
    toggle.hidden = source !== 'game';
    toggle.textContent = audio.musicOn ? ui.off : ui.on;
  };
  const changed = () => { sync(); onChange(); };
  dialog.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    if (input.name !== 'musicSource') return;
    source = input.value as MusicSource;
    sync();
    void applyMusicSource(source).then(changed);
  });
  dialog.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el === dialog) dialog.close();
    else if (el === toggle) {
      audio.setMusic(!audio.musicOn);
      if (audio.musicOn) audio.unlock();
      changed();
    } else if (el.closest('[data-spotify]')) {
      // i comandi stanno sul tavolo: si chiude la finestra per vederli
      dialog.close();
      void import('./spotify').then((m) => m.showSpotify(onChange));
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    document.querySelector<HTMLElement>('[data-action=openMusic]')?.focus();
  });
  document.body.append(dialog);
  mountTrackPanel(dialog.querySelector<HTMLElement>('[data-local-track]')!, onChange);
  sync();
  dialog.showModal();
}
