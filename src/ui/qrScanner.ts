// Lettore di QR con la fotocamera, dentro il gioco. Si scarica solo quando si tocca "Inquadra il codice QR".
// Safari (iPhone) non ha il lettore del browser (BarcodeDetector), quindi si usa la stessa libreria
// ovunque ("qr", MIT). Le immagini restano sul dispositivo: si leggono e si buttano via.
import { decodeQR } from 'qr/decode.js';
import { getLang, type Lang } from '../i18n';
import { toolIcon } from './mapTools';
import { escapeHtml as E } from './view';

const it = {
  title: 'Inquadra il codice QR',
  ask: 'Il telefono chiede il permesso di usare la fotocamera: tocca “Consenti”.',
  aim: 'Metti il codice QR dentro il riquadro.',
  other: 'Questo QR non è di una partita di Gioco Folle! Inquadra quello sullo schermo dove si gioca.',
  denied: 'La fotocamera è bloccata per questo sito. Puoi permetterla dalle impostazioni del browser, oppure scrivere il codice stanza.',
  none: 'Non trovo una fotocamera. Scrivi il codice stanza: è sullo schermo dove si gioca.',
  busy: 'La fotocamera non parte: forse la sta usando un’altra app. Riprova, oppure scrivi il codice stanza.',
  type: 'Scrivi il codice',
  retry: 'Riprova',
  close: 'Chiudi',
};
type Texts = typeof it;
const TEXTS: Record<Lang, Texts> = {
  it,
  en: {
    title: 'Scan the QR code',
    ask: 'Your phone is asking to use the camera: tap “Allow”.',
    aim: 'Place the QR code inside the frame.',
    other: 'This QR code is not a Gioco Folle! game. Scan the one on the screen where the game is.',
    denied: 'The camera is blocked for this site. You can allow it in the browser settings, or type the room code.',
    none: 'No camera found. Type the room code: it is on the screen where the game is.',
    busy: 'The camera does not start: another app may be using it. Try again, or type the room code.',
    type: 'Type the code',
    retry: 'Try again',
    close: 'Close',
  },
  es: {
    title: 'Escanea el código QR',
    ask: 'El móvil pide permiso para usar la cámara: toca “Permitir”.',
    aim: 'Pon el código QR dentro del recuadro.',
    other: 'Este QR no es de una partida de Gioco Folle! Escanea el de la pantalla donde se juega.',
    denied: 'La cámara está bloqueada para este sitio. Puedes permitirla en los ajustes del navegador o escribir el código de la sala.',
    none: 'No encuentro ninguna cámara. Escribe el código de la sala: está en la pantalla donde se juega.',
    busy: 'La cámara no arranca: quizá la usa otra app. Reinténtalo o escribe el código de la sala.',
    type: 'Escribe el código',
    retry: 'Reintentar',
    close: 'Cerrar',
  },
};

// Lato (in pixel) dell'immagine da leggere e pausa tra una lettura e l'altra: basta per un QR
// inquadrato da un metro e non scalda il telefono.
const SIDE = 720;
const PAUSE_MS = 120;

export interface ScannerHooks {
  // dal testo del QR al codice stanza (null se il QR non è di una partita)
  read: (text: string) => string | null;
  enter: (code: string) => void;
  // si preferisce scrivere il codice
  type: () => void;
}

// Che cosa dire quando la fotocamera non parte.
export function cameraProblem(name: string): 'denied' | 'none' | 'busy' {
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  return name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'TypeError' ? 'none' : 'busy';
}

export function openScanner(hooks: ScannerHooks): void {
  injectStyle();
  const s = TEXTS[getLang()];
  const dialog = document.createElement('dialog');
  dialog.className = 'qr-scan';
  dialog.setAttribute('aria-labelledby', 'qr-scan-title');
  dialog.innerHTML = `<header><h2 id="qr-scan-title">${E(s.title)}</h2>
      <button type="button" data-scan-close aria-label="${E(s.close)}">${toolIcon('close')}</button></header>
    <div class="qr-scan-view"><video playsinline muted autoplay aria-hidden="true"></video><i aria-hidden="true"></i></div>
    <p role="status" data-scan-status></p>
    <footer><button type="button" data-scan-retry hidden>${E(s.retry)}</button><button type="button" data-scan-type>${E(s.type)}</button></footer>`;
  const video = dialog.querySelector('video')!;
  const status = dialog.querySelector<HTMLElement>('[data-scan-status]')!;
  const retry = dialog.querySelector<HTMLButtonElement>('[data-scan-retry]')!;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  let stream: MediaStream | null = null;
  let timer = 0;
  let open = true;

  const say = (key: keyof Texts) => {
    // si riscrive solo se cambia, altrimenti i lettori di schermo la ripetono di continuo
    if (status.textContent !== s[key]) status.textContent = s[key];
    dialog.dataset.state = key;
    retry.hidden = key !== 'busy' && key !== 'denied';
  };
  const stop = () => {
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  };
  const start = async () => {
    stop();
    say('ask');
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } } });
      // chiuso mentre si aspettava il permesso: la fotocamera non deve restare accesa
      if (!open) return got.getTracks().forEach((t) => t.stop());
      stream = got;
      // la fotocamera può spegnersi da sola (telefonata, un'altra app)
      got.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (stream !== got) return;
        stop();
        say('busy');
      });
      video.srcObject = got;
      await video.play();
      if (!open || stream !== got) return;
      say('aim');
      look();
    } catch (e) {
      if (!open) return;
      stop();
      say(cameraProblem((e as Error)?.name ?? ''));
    }
  };
  const look = () => {
    timer = window.setTimeout(() => {
      const text = frame();
      if (text !== null) {
        const code = hooks.read(text);
        if (code) {
          dialog.close();
          return hooks.enter(code);
        }
        say('other');
      }
      look();
    }, PAUSE_MS);
  };
  // Il quadrato al centro del video, lo stesso che si vede nel riquadro.
  const frame = (): string | null => {
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (!side || video.readyState < 2) return null;
    g.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
    try {
      return decodeQR(g.getImageData(0, 0, SIDE, SIDE));
    } catch {
      return null; // nessun QR in questo fotogramma
    }
  };

  dialog.addEventListener('close', () => {
    open = false;
    stop();
    removeEventListener('pagehide', stop);
    dialog.remove();
  });
  addEventListener('pagehide', stop);
  dialog.querySelector('[data-scan-close]')!.addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-scan-type]')!.addEventListener('click', () => {
    dialog.close();
    hooks.type();
  });
  retry.addEventListener('click', () => void start());
  document.body.append(dialog);
  dialog.showModal();
  void start();
}

function injectStyle(): void {
  if (document.getElementById('qr-scan-style')) return;
  const st = document.createElement('style');
  st.id = 'qr-scan-style';
  st.textContent = `
body dialog.qr-scan { position: fixed; inset: 0; width: 100%; height: 100dvh; max-width: none; max-height: none; margin: 0; border: 0; border-radius: 0; background: #fffaf4; color: #351427; overflow-y: auto;
  padding: max(10px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
.qr-scan[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; gap: 14px; justify-items: center; }
.qr-scan > * { width: 100%; max-width: 520px; }
.qr-scan header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.qr-scan h2 { margin: 0; font: 400 1.35rem/1.2 Titan, var(--font); color: inherit; }
.qr-scan button { min-height: 52px; padding: 8px 18px; border: 2px solid #461127; border-radius: 14px; background: #fff4ec; color: #401327; font: 800 1.05rem/1.2 var(--font); box-shadow: 0 3px #65172c; }
.qr-scan header button { flex: none; width: 48px; min-height: 48px; padding: 0; display: grid; place-items: center; background: none; color: inherit; border-color: transparent; box-shadow: none; }
.qr-scan :focus-visible { outline: 3px solid #bf2017; outline-offset: 2px; }
.qr-scan-view { position: relative; align-self: center; width: min(100%, 60dvh); aspect-ratio: 1; border-radius: 24px; overflow: hidden; background: #1f0a16; }
.qr-scan video { width: 100%; height: 100%; object-fit: cover; display: block; }
.qr-scan-view i { position: absolute; inset: 11%; border-radius: 20px; border: 4px solid #8affda; }
.qr-scan:not([data-state=aim], [data-state=other]) .qr-scan-view i { border: 4px dashed #a5788d; }
.qr-scan p { margin: 0; min-height: 4.2em; text-align: center; font-size: 1.08rem; line-height: 1.4; font-weight: 700; text-wrap: balance; }
.qr-scan footer { display: grid; gap: 10px; }
.qr-scan [data-scan-retry] { background: #bf2017; color: #fff; }
@media (max-height: 520px) and (orientation: landscape) {
  .qr-scan[open] { grid-template: auto minmax(0, 1fr) auto / auto minmax(0, 1fr); column-gap: 20px; align-items: center; }
  .qr-scan > * { max-width: none; } .qr-scan-view { grid-area: 1 / 1 / 4; width: auto; height: calc(100dvh - 32px); }
}`;
  document.head.append(st);
}
