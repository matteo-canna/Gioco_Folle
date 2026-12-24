// Schermata di recupero dagli errori imprevisti (B2), caricata con import() solo se serve.
// Non invia mai dati da sola: il link "Segnala il problema" usa report.ts e si apre solo su clic.
import './crashRecovery.css';
import type { StorageLike } from '../progression/safeStore';
import { t } from '../i18n';

export const RECOVERY_LOOP_KEY = 'sdrogopoli-recupero-ciclo';
export const LOOP_WINDOW_MS = 20_000;
export const MAX_RECOVERIES_IN_WINDOW = 2;

const BENIGN_PATTERNS = [
  /ResizeObserver loop/i,
  /Script error\.?$/i,
  /NotAllowedError/i,
  /play\(\) failed because the user didn't interact/i,
  // rete assente o file non scaricato: la funzione in più non parte, la partita sì
  /Failed to fetch|Load failed|NetworkError when attempting|Importing a module script failed|error loading dynamically imported module/i,
];
// Errori del browser (rete, audio, video, collegamenti tra dispositivi) che non fermano la partita.
const BENIGN_NAMES = new Set(['AbortError', 'RuleError', 'NotAllowedError', 'NotSupportedError', 'NetworkError', 'InvalidStateError', 'OperationError', 'TimeoutError', 'EncodingError', 'QuotaExceededError']);

// Vero se l'errore è innocuo o già gestito altrove e non richiede di fermare la partita.
export function isBenignError(err: unknown, message = ''): boolean {
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
  const text = `${name} ${message || (err instanceof Error ? err.message : typeof err === 'string' ? err : '')}`.trim();
  if (BENIGN_NAMES.has(name)) return true;
  // errori delle estensioni del browser: non sono del gioco
  if (err instanceof Error && /(?:chrome|moz|safari-web)-extension:\/\//.test(err.stack ?? '')) return true;
  if (name === 'EngineError' && (code === 'superseded' || code === 'aborted' || code === 'disposed')) return true;
  if (!err && !text) return true;
  return BENIGN_PATTERNS.some((re) => re.test(text));
}

// Riepilogo breve e ripulito da mostrare nei dettagli tecnici e nella segnalazione manuale.
export function formatCrashSummary(err: unknown, fallback = ''): string {
  const raw =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : fallback;
  const clean = (raw || fallback || 'Unexpected error').replace(/\s+/g, ' ').trim();
  return clean.slice(0, 240);
}

// Protezione contro i cicli di ricaricamento: conta i recuperi negli ultimi LOOP_WINDOW_MS ms.
export class RecoveryLoopGuard {
  constructor(
    private store: StorageLike | null | undefined,
    private now: () => number = () => Date.now(),
  ) {}

  private read(): number[] {
    if (!this.store) return [];
    try {
      const raw = JSON.parse(this.store.getItem(RECOVERY_LOOP_KEY) ?? '[]');
      if (!Array.isArray(raw)) return [];
      const cutoff = this.now() - LOOP_WINDOW_MS;
      return raw.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= cutoff);
    } catch {
      return [];
    }
  }

  private write(list: number[]): void {
    if (!this.store) return;
    try {
      this.store.setItem(RECOVERY_LOOP_KEY, JSON.stringify(list));
    } catch {
      /* archiviazione non disponibile */
    }
  }

  isLooping(): boolean {
    return this.read().length >= MAX_RECOVERIES_IN_WINDOW;
  }

  record(): boolean {
    const recent = [...this.read(), this.now()];
    this.write(recent);
    return recent.length > MAX_RECOVERIES_IN_WINDOW;
  }

  reset(): void {
    try {
      this.store?.removeItem(RECOVERY_LOOP_KEY);
    } catch {
      /* archiviazione non disponibile */
    }
  }
}

export interface CrashRecoveryOptions {
  summary: string;
  canResume: boolean;
  reportHref: string;
  looping?: boolean;
  onResume: () => void | Promise<void>;
  onHome: () => void;
}

// Mostra la finestra di recupero (una sola alla volta) con le tre azioni sicure.
export function showCrashRecovery(opts: CrashRecoveryOptions): HTMLDialogElement {
  const existing = document.querySelector<HTMLDialogElement>('dialog.crash-dialog');
  if (existing) return existing;
  const dialog = document.createElement('dialog');
  dialog.className = 'crash-dialog';
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'crash-title');

  const h2 = document.createElement('h2');
  h2.id = 'crash-title';
  h2.textContent = t('crash.title');

  const body = document.createElement('p');
  body.textContent = opts.looping ? t('crash.loopBody') : t('crash.body');

  const details = document.createElement('details');
  details.className = 'crash-details';
  const sum = document.createElement('summary');
  sum.textContent = t('crash.details');
  const pre = document.createElement('pre');
  pre.textContent = opts.summary;
  details.append(sum, pre);

  const actions = document.createElement('div');
  actions.className = 'crash-actions';

  const close = () => {
    if (dialog.open) dialog.close();
    dialog.remove();
  };

  if (opts.canResume && !opts.looping) {
    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'primary';
    resumeBtn.dataset.crashAction = 'resume';
    resumeBtn.textContent = t('crash.resume');
    resumeBtn.addEventListener('click', () => {
      close();
      void opts.onResume();
    });
    actions.append(resumeBtn);
  }

  const homeBtn = document.createElement('button');
  homeBtn.type = 'button';
  homeBtn.className = opts.canResume && !opts.looping ? '' : 'primary';
  homeBtn.dataset.crashAction = 'home';
  homeBtn.textContent = t('crash.home');
  homeBtn.addEventListener('click', () => {
    close();
    opts.onHome();
  });
  actions.append(homeBtn);

  const reportLink = document.createElement('a');
  reportLink.href = opts.reportHref;
  reportLink.target = '_blank';
  reportLink.rel = 'noopener';
  reportLink.className = 'link';
  reportLink.dataset.crashAction = 'report';
  reportLink.textContent = t('crash.report');
  actions.append(reportLink);

  const privacy = document.createElement('p');
  privacy.className = 'crash-privacy';
  privacy.textContent = t('crash.privacy');

  dialog.addEventListener('cancel', (e) => e.preventDefault());
  dialog.append(h2, body, details, actions, privacy);
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
