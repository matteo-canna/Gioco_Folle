// Aggiornamento dell'app per Mac: chiede alla parte nativa (src-tauri/src/update.rs) se su GitHub
// c'è una versione più nuova e la scarica, la installa al posto di questa e riapre il gioco.
// All'avvio succede da solo nella schermata di caricamento (updateOnSplash); nelle impostazioni
// c'è anche il pulsante per controllare a mano.
// Pezzo caricato solo nell'app per Mac (import dinamico dietro DESKTOP), con i suoi testi.
import { getLang } from '../i18n';

interface UpdateInfo {
  available: boolean;
  version: string;
  built: string;
  size: number;
  sha256?: string;
  can_install: boolean;
}

interface Progress {
  phase: 'download' | 'install' | 'restart';
  done: number;
  total: number;
}

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

const TEXTS = {
  it: {
    title: 'Aggiornamento dell’app',
    check: 'Cerca aggiornamenti',
    checking: 'Controllo la versione online…',
    latest: 'Hai già l’ultima versione.',
    found: (v: string, when: string) => `C’è una versione nuova (${v}, ${when}).`,
    install: 'Aggiorna ora',
    installing: 'Scarico e installo… il gioco si riapre da solo.',
    error: (e: string) => `Aggiornamento non riuscito: ${e}`,
    banner: 'C’è una versione nuova dell’app.',
    later: 'Più tardi',
    splashCheck: 'Cerco aggiornamenti…',
    splashDownload: (v: string) => `Scarico la versione ${v}…`,
    splashInstall: 'Installo l’aggiornamento…',
    splashRestart: 'Fatto! Riapro il gioco aggiornato…',
    splashFail: 'Aggiornamento non riuscito, si gioca con questa versione.',
  },
  en: {
    title: 'App update',
    check: 'Check for updates',
    checking: 'Checking the online version…',
    latest: 'You already have the latest version.',
    found: (v: string, when: string) => `A new version is available (${v}, ${when}).`,
    install: 'Update now',
    installing: 'Downloading and installing… the game will reopen by itself.',
    error: (e: string) => `Update failed: ${e}`,
    banner: 'A new version of the app is available.',
    later: 'Later',
    splashCheck: 'Looking for updates…',
    splashDownload: (v: string) => `Downloading version ${v}…`,
    splashInstall: 'Installing the update…',
    splashRestart: 'Done! Reopening the updated game…',
    splashFail: 'Update failed, playing with this version.',
  },
  es: {
    title: 'Actualización de la app',
    check: 'Buscar actualizaciones',
    checking: 'Compruebo la versión en línea…',
    latest: 'Ya tienes la última versión.',
    found: (v: string, when: string) => `Hay una versión nueva (${v}, ${when}).`,
    install: 'Actualizar ahora',
    installing: 'Descargo e instalo… el juego se vuelve a abrir solo.',
    error: (e: string) => `No se pudo actualizar: ${e}`,
    banner: 'Hay una versión nueva de la app.',
    later: 'Más tarde',
    splashCheck: 'Busco actualizaciones…',
    splashDownload: (v: string) => `Descargo la versión ${v}…`,
    splashInstall: 'Instalo la actualización…',
    splashRestart: '¡Listo! Vuelvo a abrir el juego actualizado…',
    splashFail: 'No se pudo actualizar, se juega con esta versión.',
  },
};

function txt() {
  return TEXTS[getLang()] ?? TEXTS.it;
}

function invoke(): Invoke | null {
  const tauri = (window as unknown as { __TAURI__?: { core?: { invoke?: Invoke } } }).__TAURI__;
  return tauri?.core?.invoke ?? null;
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(getLang() === 'it' ? 'it-IT' : getLang() === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export async function checkUpdate(): Promise<UpdateInfo> {
  const call = invoke();
  if (!call) throw new Error('Tauri');
  return call<UpdateInfo>('check_update');
}

// Installa l'aggiornamento: se riesce l'app si chiude e si riapre, quindi qui si torna solo con un errore.
export async function installUpdate(size = 0, sha256?: string): Promise<void> {
  const call = invoke();
  if (!call) throw new Error('Tauri');
  await call('install_update', { size, sha256 });
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

type Unlisten = () => void;
type Listen = (event: string, cb: (e: { payload: Progress }) => void) => Promise<Unlisten>;

function listen(): Listen | null {
  const tauri = (window as unknown as { __TAURI__?: { event?: { listen?: Listen } } }).__TAURI__;
  return tauri?.event?.listen ?? null;
}

function mb(bytes: number): string {
  return (bytes / 1048576).toLocaleString(getLang() === 'en' ? 'en-GB' : getLang(), { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}

// All'avvio, nella schermata di caricamento: se c'è una versione nuova la scarica e la installa
// mostrando l'avanzamento sulla barra, poi l'app si chiude e si riapre aggiornata. Se si è offline,
// la rete è lenta o qualcosa va storto si torna subito al gioco con la versione di adesso.
// Finché lavora tiene aperta la schermata (runLoading aspetta questa promessa).
export async function updateOnSplash(): Promise<void> {
  const splash = document.querySelector<HTMLElement>('#splash');
  let info: UpdateInfo;
  // se il controllo tarda (rete lenta) si dice cosa si sta aspettando
  const slow = setTimeout(() => {
    const status = splash?.querySelector<HTMLElement>('.splash-status');
    if (status && !splash?.dataset.update) status.textContent = txt().splashCheck;
  }, 1600);
  try {
    // al massimo pochi secondi: chi è offline non deve aspettare
    info = await Promise.race([checkUpdate(), wait(9000).then(() => Promise.reject(new Error('lento')))]);
  } catch {
    return;
  } finally {
    clearTimeout(slow);
  }
  if (!info.available) return;
  // app aperta dal DMG o da una cartella in sola lettura: niente sostituzione, resta l'avviso
  if (!info.can_install || !splash || splash.classList.contains('hide')) {
    showToast(info);
    return;
  }
  const T = txt();
  const bar = splash.querySelector<HTMLElement>('.splash-bar span');
  const status = splash.querySelector<HTMLElement>('.splash-status');
  const pctEl = splash.querySelector<HTMLElement>('.splash-pct');
  // da qui la barra è dell'aggiornamento: runLoading non la tocca più
  splash.dataset.update = 'on';
  // le finestre già aperte (benvenuto, "chi gioca?") stanno sopra a tutto: si nascondono finché si aggiorna
  document.documentElement.classList.add('app-updating');
  splash.classList.add('determinate');
  const show = (label: string, pct: number | null) => {
    if (status) status.textContent = label;
    if (pct === null) return;
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    if (bar) bar.style.width = `${p}%`;
    if (pctEl) pctEl.textContent = `${p}%`;
    splash.querySelector('.splash-bar')?.setAttribute('aria-valuenow', String(p));
  };
  show(T.splashDownload(info.version), 0);
  let stop: Unlisten | undefined;
  try {
    stop = await listen()?.('update-progress', ({ payload }) => {
      if (payload.phase === 'download') {
        const size = payload.total ? ` ${mb(payload.done)} / ${mb(payload.total)} MB` : ` ${mb(payload.done)} MB`;
        // il download vale il 90% della barra, l'installazione il resto
        show(T.splashDownload(info.version) + size, payload.total ? (payload.done / payload.total) * 90 : null);
      } else if (payload.phase === 'install') show(T.splashInstall, 95);
      else show(T.splashRestart, 100);
    });
  } catch {
    /* senza eventi resta la scritta fissa: l'aggiornamento va avanti lo stesso */
  }
  try {
    await installUpdate(info.size, info.sha256);
    // se riesce l'app si chiude da sola: qui si arriva solo se non si è chiusa
    show(T.splashRestart, 100);
    await wait(8000);
  } catch (e) {
    show(`${T.splashFail} (${message(e)})`, null);
    await wait(3500);
  }
  stop?.();
  delete splash.dataset.update;
  document.documentElement.classList.remove('app-updating');
}

function message(e: unknown): string {
  return typeof e === 'string' ? e : e instanceof Error ? e.message : String(e);
}

// Riquadro nelle impostazioni: pulsante per cercare e, se c'è, per installare.
export function mountUpdatePanel(box: HTMLElement): void {
  const T = txt();
  box.innerHTML = `<legend>${T.title}</legend>
    <p class="hint" data-update-status aria-live="polite"></p>
    <button type="button" data-update-check>${T.check}</button>
    <button type="button" class="primary" data-update-install hidden>${T.install}</button>`;
  const status = box.querySelector<HTMLElement>('[data-update-status]')!;
  const check = box.querySelector<HTMLButtonElement>('[data-update-check]')!;
  const install = box.querySelector<HTMLButtonElement>('[data-update-install]')!;
  let lastSize = 0;
  let lastSha256: string | undefined;
  check.addEventListener('click', async () => {
    check.disabled = true;
    status.textContent = T.checking;
    try {
      const info = await checkUpdate();
      status.textContent = info.available ? T.found(info.version, when(info.built)) : T.latest;
      install.hidden = !info.available;
      lastSize = info.size;
      lastSha256 = info.sha256;
      if (info.available) install.focus();
    } catch (e) {
      status.textContent = T.error(message(e));
    }
    check.disabled = false;
  });
  install.addEventListener('click', async () => {
    install.disabled = check.disabled = true;
    status.textContent = T.installing;
    try {
      await installUpdate(lastSize, lastSha256);
    } catch (e) {
      status.textContent = T.error(message(e));
      install.disabled = check.disabled = false;
    }
  });
}

// Avviso in basso con "Aggiorna ora", quando l'aggiornamento all'avvio non si può fare da solo.
function showToast(info: UpdateInfo): void {
  if (document.querySelector('.update-toast')) return;
  const T = txt();
  const bar = document.createElement('div');
  bar.className = 'update-toast';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span data-update-status>${T.banner} (${info.version}, ${when(info.built)})</span>
    <button type="button" class="primary" data-update-install>${T.install}</button>
    <button type="button" class="link" data-update-later>${T.later}</button>`;
  document.body.append(bar);
  bar.querySelector('[data-update-later]')!.addEventListener('click', () => bar.remove());
  const btn = bar.querySelector<HTMLButtonElement>('[data-update-install]')!;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    bar.querySelector('[data-update-status]')!.textContent = T.installing;
    try {
      await installUpdate(info.size, info.sha256);
    } catch (e) {
      bar.querySelector('[data-update-status]')!.textContent = T.error(message(e));
      btn.disabled = false;
    }
  });
}
