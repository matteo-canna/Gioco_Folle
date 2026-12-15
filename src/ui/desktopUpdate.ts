// "Aggiorna l'app" nell'app per Mac: chiede alla parte nativa (src-tauri/src/update.rs) se su GitHub
// c'è una versione più nuova e, con un tocco, la scarica, la installa al posto di questa e riapre il gioco.
// Pezzo caricato solo nell'app per Mac (import dinamico dietro DESKTOP), con i suoi testi.
import { getLang } from '../i18n';

interface UpdateInfo {
  available: boolean;
  version: string;
  built: string;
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
export async function installUpdate(): Promise<void> {
  const call = invoke();
  if (!call) throw new Error('Tauri');
  await call('install_update');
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
  check.addEventListener('click', async () => {
    check.disabled = true;
    status.textContent = T.checking;
    try {
      const info = await checkUpdate();
      status.textContent = info.available ? T.found(info.version, when(info.built)) : T.latest;
      install.hidden = !info.available;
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
      await installUpdate();
    } catch (e) {
      status.textContent = T.error(message(e));
      install.disabled = check.disabled = false;
    }
  });
}

// All'avvio, in silenzio: se c'è una versione nuova compare un avviso in basso con "Aggiorna ora".
export async function announceUpdate(): Promise<void> {
  let info: UpdateInfo;
  try {
    info = await checkUpdate();
  } catch {
    return;
  }
  if (!info.available || document.querySelector('.update-toast')) return;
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
      await installUpdate();
    } catch (e) {
      bar.querySelector('[data-update-status]')!.textContent = T.error(message(e));
      btn.disabled = false;
    }
  });
}
