// Ciclo 3 (L9): profilo su un altro dispositivo con un QR, senza file e senza server.
// Chi manda apre la finestra dal profilo e mostra il QR; chi riceve lo inquadra, si apre il gioco con
// "#trasferisci=<codice>" e la stessa finestra in modalità ricezione. Tutti e due confermano prima che
// parta qualunque dato; chi riceve vede l'anteprima e conferma di nuovo (src/net/profileTransfer.ts).
// Questo modulo si scarica solo quando serve (import() da setup.ts e main.ts).
import { renderSVG } from 'uqr';
import { parseTransferHash, ProfileReceiver, ProfileSender, transferCode, transferLink, type TransferStatus } from '../net/profileTransfer';
import { bundleFile, loadCampaign, loadChallenges, loadSpecs, type ProgressOps, type SaveBundle } from '../progression/saveBundle';
import { emptyCampaign } from '../progression/campaign';
import { emptySpecs } from '../progression/specializations';
import { emptyChallenges } from '../progression/challenges';
import { t, type MsgKey } from '../i18n';
import { KEYS, loadProgress, parseProgress, type Progress } from './prefs';
import { mergeProgress } from './profile';
import { loadMyRules } from './myRules';
import { openTransport } from './online';
import { toolIcon } from './mapTools';
import { DESKTOP } from './platform';
import { PUBLIC_URL } from './phones';

const OPS: ProgressOps<Progress> = {
  parse: parseProgress,
  merge: mergeProgress,
  count: (p) => ({ games: p.profile.games, unlocked: p.unlocked, title: p.title }),
};

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// Profilo, campagna, specializzazioni e sfide di questo dispositivo.
function myBundle(): SaveBundle<Progress> {
  const s = store();
  return {
    progress: loadProgress(),
    campaign: loadCampaign(s).data ?? emptyCampaign(),
    specs: loadSpecs(s).data ?? emptySpecs(),
    challenges: loadChallenges(s).data ?? emptyChallenges(),
  };
}

const FINAL = new Set(['applied', 'nothingNew', 'declined', 'invalid', 'future', 'timeout', 'versionMismatch']);

function statusText(s: TransferStatus): string {
  if (s.code === 'preview') {
    const a = s.summary?.adds ?? {};
    return t('transfer.preview', { games: a.games ?? 0, achievements: a.achievements ?? 0, stages: a.stages ?? 0, rules: a.rules ?? 0 });
  }
  return t(`transfer.${s.code}` as MsgKey);
}

interface Side {
  status: TransferStatus;
  onStatus(cb: (s: TransferStatus) => void): void;
  confirm(): void;
  decline(): void;
  close(): void;
}

function openDialog(qr: string, side: Side, onDone: (applied: boolean) => void, link = ''): void {
  document.querySelector('.transfer-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'transfer-dialog';
  dialog.setAttribute('aria-labelledby', 'transfer-title');
  if (link) dialog.dataset.transferLink = link;
  dialog.innerHTML = `
    <h2 id="transfer-title">${toolIcon('phone')} ${t('transfer.title')}</h2>
    ${qr ? `<div class="transfer-qr" role="img" aria-label="${t('transfer.scan')}">${qr}</div><p class="hint">${t('transfer.scan')}</p>` : ''}
    <p class="transfer-status" role="status" aria-live="polite" data-transfer-status></p>
    <div class="transfer-buttons">
      <button type="button" class="primary" data-transfer-ok hidden>${t('transfer.confirm')}</button>
      <button type="button" data-transfer-no>${t('btn.close')}</button>
    </div>`;
  document.body.append(dialog);
  const line = dialog.querySelector<HTMLElement>('[data-transfer-status]')!;
  const ok = dialog.querySelector<HTMLButtonElement>('[data-transfer-ok]')!;
  const no = dialog.querySelector<HTMLButtonElement>('[data-transfer-no]')!;
  let confirmedAt: string | null = null;
  const show = (s: TransferStatus) => {
    line.textContent = statusText(s);
    const done = FINAL.has(s.code);
    // si conferma una volta quando i due dispositivi si sono trovati, e di nuovo sull'anteprima
    ok.hidden = done || !(s.code === 'connected' || s.code === 'preview') || confirmedAt === s.code;
    if (done) onDone(s.code === 'applied');
  };
  side.onStatus(show);
  show(side.status);
  ok.addEventListener('click', () => {
    confirmedAt = side.status.code;
    side.confirm();
    show(side.status);
  });
  no.addEventListener('click', () => {
    if (!FINAL.has(side.status.code)) side.decline();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    side.close();
    dialog.remove();
  });
  dialog.showModal();
}

// Dal profilo: "Porta il profilo su un altro dispositivo".
export async function openSendDialog(): Promise<void> {
  const code = transferCode();
  const base = DESKTOP ? PUBLIC_URL : `${location.origin}${location.pathname}${location.search}`;
  const transport = await openTransport(code);
  const sender = new ProfileSender(transport, JSON.stringify(bundleFile(myBundle())), { rules: loadMyRules() });
  const link = transferLink(base, code);
  openDialog(renderSVG(link, { border: 2, pixelSize: 6, ecc: 'M' }), sender, () => undefined, link);
}

// Il codice del passaggio nell'indirizzo, se c'è.
export function transferFromHash(hash = location.hash): string | null {
  return parseTransferHash(hash);
}

// All'avvio con "#trasferisci=<codice>": si riceve il profilo. onApplied ridisegna con i dati nuovi.
export async function openReceiveDialog(code: string, onApplied: () => void): Promise<void> {
  const transport = await openTransport(code);
  const receiver = new ProfileReceiver(transport, {
    mine: myBundle(),
    ops: OPS,
    store: store(),
    progressKey: KEYS.profile,
    rules: loadMyRules(),
  });
  openDialog('', receiver, (applied) => {
    if (applied) onApplied();
  });
}
