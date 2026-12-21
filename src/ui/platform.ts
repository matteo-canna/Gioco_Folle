// Versione per Mac (app desktop fatta con Tauri, cartella src-tauri/).
// Si costruisce con `vite build --mode desktop`: niente gioco online, niente service worker,
// e i link esterni si aprono nel browser di sistema invece che dentro la finestra del gioco.
export const DESKTOP = import.meta.env.MODE === 'desktop';

// Brano MP3 locale ("La Passion"): attivo solo nella versione PC/Mac (Tauri) o in locale
// (sviluppo / localhost), mai nella versione pubblica online (GitHub Pages / itch.io).
export function localMusicAllowed(
  loc: Pick<Location, 'hostname' | 'protocol'> | undefined = typeof location !== 'undefined' ? location : undefined,
  isDev: boolean = import.meta.env.DEV,
): boolean {
  if (DESKTOP || isDev) return true;
  if (!loc) return false;
  if (loc.protocol === 'file:' || loc.protocol === 'tauri:') return true;
  return loc.hostname === 'localhost' || loc.hostname === '127.0.0.1' || loc.hostname === '[::1]';
}

interface TauriGlobal {
  opener?: { openUrl: (url: string) => Promise<void> };
}

// true se il link va aperto fuori dalla finestra del gioco (pagine web e segnalazioni)
export function isExternalLink(href: string): boolean {
  return /^(https?:|mailto:)/i.test(href);
}

// Nell'app per Mac un link con target="_blank" non aprirebbe niente: lo si passa al browser di sistema.
export function setupDesktopLinks(): void {
  if (!DESKTOP) return;
  document.addEventListener('click', (e) => {
    const link = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || !isExternalLink(link.href)) return;
    const tauri = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
    if (!tauri?.opener) return;
    e.preventDefault();
    void tauri.opener.openUrl(link.href).catch(() => {});
  });
}
