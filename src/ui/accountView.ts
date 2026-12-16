// Finestra degli account (src/progression/accounts.ts): chi gioca su questo dispositivo, con il suo
// personaggio, le sue impostazioni e la sua carriera. Si scarica solo quando serve (import() da setup.ts).
// Dopo un cambio di account la pagina si ricarica: tutti i moduli rileggono le preferenze di chi è entrato.
import { activeAccount, cleanName, findByName, loadRegistry, MAX_ACCOUNTS, MAX_NAME, readBundle, snapshot, type AccountCode, type AccountInfo, type AccountRegistry } from '../progression/accounts';
import { checkPin, createAccount, ensureAccounts, makePin, removeAccount, renameAccount, setAccountCloud, setAccountPin, switchAccount, validPin } from '../progression/accountOps';
import { t } from '../i18n';
import { at, type AccountText } from '../i18n/accountTexts';
import { characterDef, characterImg, defaultAppearance } from './characters';
import { setupLooks } from './lookPicker';
import { toolIcon } from './mapTools';
import { KEYS, loadFriends, nameKey, ownerName } from './prefs';
import { escapeHtml } from './view';
import './styles/accounts.css';

// Nella scheda: la scelta di chi gioca è già stata fatta (non si richiede a ogni ricarica).
const CHOSEN = 'sdrogopoli-account-scelto';

type Step =
  | { kind: 'list' }
  | { kind: 'pin'; id: string; then: 'enter' | 'delete' | 'changePin' | 'removePin' }
  | { kind: 'new' }
  | { kind: 'rename' }
  | { kind: 'newPin' }
  | { kind: 'delete'; id: string }
  | { kind: 'code'; code: string; name: string; then: 'reload' | 'list' }
  | { kind: 'login' };

function store(): Storage {
  return window.localStorage;
}

function errorText(code: AccountCode): string {
  const keys: Partial<Record<AccountCode, AccountText>> = { nameTaken: 'nameTaken', badName: 'badName', quota: 'noSpace' };
  return code === 'full' ? at('full', { n: MAX_ACCOUNTS }) : at(keys[code] ?? 'error');
}

// Pedina e colore del primo posto dell'account (quelli scelti l'ultima volta).
function avatar(r: AccountRegistry, a: AccountInfo): string {
  let look = defaultAppearance(0);
  try {
    const raw = a.id === r.active ? snapshot(store())[KEYS.looks] : readBundle(store(), a.id)?.[KEYS.looks];
    const saved = JSON.parse(raw ?? '[]');
    if (Array.isArray(saved) && saved[0]) look = { ...look, ...saved[0] };
  } catch {
    /* pedina predefinita */
  }
  return `<span class="account-face" style="--c:${escapeHtml(look.color)}" aria-hidden="true">${characterImg(characterDef(look.character).id)}</span>`;
}

// l'account senza nome in uso si chiama come il proprietario, se c'è (prima partita finita)
const label = (a: AccountInfo, r?: AccountRegistry): string => (!a.auto ? a.name : (r && a.id === r.active && ownerName()) || at('me'));

function reload(): void {
  try {
    sessionStorage.setItem(CHOSEN, '1');
  } catch {
    /* ignora */
  }
  location.reload();
}

// Apre la finestra. "startup": all'avvio, quando sul dispositivo ci sono più account.
export function openAccounts(startup = false): void {
  const first = ensureAccounts(store()).registry;
  if (!first) return;
  document.querySelector('.account-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'account-dialog';
  dialog.setAttribute('aria-labelledby', 'account-title');
  document.body.append(dialog);
  let step: Step = { kind: 'list' };
  let error = '';
  const reg = (): AccountRegistry => loadRegistry(store()) ?? first;

  const pinField = (name: string, labelKey: AccountText) => `<label class="account-field">${at(labelKey)}
      <input name="${name}" type="password" inputmode="numeric" autocomplete="off" pattern="[0-9]*" maxlength="8"></label>`;
  const nameField = (value = '') => `<label class="account-field">${at('name')}
      <input name="name" maxlength="${MAX_NAME}" autocomplete="nickname" value="${escapeHtml(value)}" required></label>`;
  const formButtons = (ok: AccountText) => `<div class="transfer-buttons">
      <button type="submit" class="primary">${at(ok)}</button>
      <button type="button" data-account-back>${at('cancel')}</button></div>`;

  const render = () => {
    const r = reg();
    const me = activeAccount(r);
    let body = '';
    if (step.kind === 'list') {
      const rows = r.accounts
        .map((a) => {
          const inUse = a.id === r.active;
          return `<li><button type="button" class="account-row ${inUse ? 'in-use' : ''}" data-account="${a.id}" ${inUse && !startup ? 'aria-current="true"' : ''}>
            ${avatar(r, a)}<span class="account-name">${escapeHtml(label(a, r))}</span>
            ${a.pin ? `<span class="account-lock" title="PIN">${toolIcon('lock')}</span>` : ''}
            ${inUse ? `<small class="account-badge">${at('inUse')}</small>` : ''}</button></li>`;
        })
        .join('');
      body = `<p class="hint">${at('hint')}</p>
        <ul class="account-list">${rows}</ul>
        ${r.accounts.length < MAX_ACCOUNTS ? `<button type="button" class="account-add" data-account-new>${toolIcon('plus')} ${at('new')}</button>` : ''}
        ${r.accounts.length < MAX_ACCOUNTS ? `<button type="button" class="account-add" data-account-login>${toolIcon('phone')} ${at('login')}</button>` : ''}
        ${startup ? '' : `<details class="account-manage"><summary>${escapeHtml(at('manage', { name: label(me, r) }))}</summary>
          <div class="account-actions">
            <button type="button" data-account-rename>${toolIcon('pencil')} ${at('rename')}</button>
            <button type="button" data-account-pin>${toolIcon('lock')} ${at(me.pin ? 'changePin' : 'setPin')}</button>
            ${me.pin ? `<button type="button" data-account-nopin>${at('removePin')}</button>` : ''}
            ${me.cloud ? `<button type="button" data-account-cloud-show>${at('cloudShow')}</button><button type="button" data-account-cloud-stop>${at('cloudStop')}</button>` : `<button type="button" data-account-cloud-start>${at('cloudStart')}</button>`}
            ${r.accounts.length > 1 ? `<button type="button" class="danger" data-account-delete>${toolIcon('bin')} ${at('delete')}</button>` : ''}
          </div></details>`}
        <div class="transfer-buttons">${startup && me.pin ? '' : `<button type="button" data-account-close>${t('btn.close')}</button>`}</div>`;
    } else if (step.kind === 'pin') {
      const a = r.accounts.find((x) => x.id === (step as { id: string }).id) ?? me;
      body = `<form data-account-form="pin">
          <p>${escapeHtml(at('pinAsk', { name: label(a) }))}</p>
          ${pinField('pin', 'pinLabel')}
          ${formButtons(step.then === 'enter' ? 'enter' : 'save')}</form>`;
    } else if (step.kind === 'new') {
      body = `<form data-account-form="new">
          ${nameField()}
          ${pinField('pin', 'pinOptional')}
          <p class="hint">${at('pinNote')}</p>
          <label class="account-check"><input type="checkbox" name="cloud" checked> ${at('cloudOn')}</label>
          <p class="hint">${at('cloudHint')}</p>
          ${formButtons('create')}</form>`;
    } else if (step.kind === 'code') {
      const pretty = escapeHtml(step.code);
      body = `<form data-account-form="code">
          <h3>${at('codeTitle')}</h3>
          <p class="account-code" data-code>${pretty}</p>
          <p class="hint">${at('codeText')}</p>
          <input class="account-user" name="username" autocomplete="username" value="${escapeHtml(step.name)}" readonly aria-label="${at('name')}">
          <input class="account-secret" type="password" name="password" autocomplete="new-password" value="${pretty}" readonly aria-label="${at('codeLabel')}">
          <div class="transfer-buttons">
            <button type="submit" class="primary">${at('codeSaved')}</button>
            <button type="button" data-account-copy>${at('copy')}</button></div></form>`;
    } else if (step.kind === 'login') {
      body = `<form data-account-form="login">
          <label class="account-field">${at('name')}<input name="name" maxlength="${MAX_NAME}" autocomplete="username" required></label>
          <label class="account-field">${at('codeLabel')}<input name="code" type="password" autocomplete="current-password" autocapitalize="characters" spellcheck="false" required></label>
          ${formButtons('loginGo')}</form>`;
    } else if (step.kind === 'rename') {
      body = `<form data-account-form="rename">${nameField(me.auto ? '' : me.name)}${formButtons('save')}</form>`;
    } else if (step.kind === 'newPin') {
      body = `<form data-account-form="newPin">${pinField('pin', 'newPin')}<p class="hint">${at('pinNote')}</p>${formButtons('save')}</form>`;
    } else {
      const a = r.accounts.find((x) => x.id === (step as { id: string }).id) ?? me;
      body = `<p>${escapeHtml(at('deleteAsk', { name: label(a) }))}</p>
        <div class="transfer-buttons">
          <button type="button" class="primary danger" data-account-delete-yes>${at('deleteYes')}</button>
          <button type="button" data-account-back>${at('cancel')}</button></div>`;
    }
    // dopo un errore si rimette quello che era già scritto
    const prev = dialog.querySelector<HTMLFormElement>('form');
    const kept = prev ? Object.fromEntries([...prev.querySelectorAll<HTMLInputElement>('input:not([readonly]):not([type=checkbox])')].map((i) => [`${prev.dataset.accountForm}:${i.name}`, i.value])) : {};
    dialog.innerHTML = `<h2 id="account-title">${toolIcon('pawn')} ${at(startup ? 'who' : 'title')}</h2>
      ${body}<p class="account-error" role="alert" ${error ? '' : 'hidden'}>${escapeHtml(error)}</p>`;
    const form = dialog.querySelector<HTMLFormElement>('form');
    form?.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
      const v = kept[`${form.dataset.accountForm}:${i.name}`];
      if (v !== undefined) i.value = v;
    });
    (dialog.querySelector<HTMLElement>('form input:not([readonly])') ?? dialog.querySelector<HTMLElement>('form button[type=submit]') ?? dialog.querySelector<HTMLElement>('.account-row.in-use') ?? dialog.querySelector<HTMLElement>('button'))?.focus();
  };

  const go = (next: Step) => {
    step = next;
    error = '';
    render();
  };

  const enter = (id: string) => {
    const r = reg();
    if (id === r.active) {
      if (startup) reload();
      else dialog.close();
      return;
    }
    const res = switchAccount(store(), id);
    if (res.code === 'ok') reload();
    else {
      error = errorText(res.code);
      render();
    }
  };

  // Dopo il PIN giusto (o senza PIN): cosa si voleva fare.
  const afterPin = async (then: Step & { kind: 'pin' }) => {
    if (then.then === 'enter') return enter(then.id);
    if (then.then === 'delete') return go({ kind: 'delete', id: then.id });
    if (then.then === 'changePin') return go({ kind: 'newPin' });
    const res = setAccountPin(store(), then.id, null);
    if (res.code !== 'ok') error = errorText(res.code);
    step = { kind: 'list' };
    render();
  };

  const needPin = (id: string, then: 'enter' | 'delete' | 'changePin' | 'removePin') => {
    const a = reg().accounts.find((x) => x.id === id);
    if (!a) return;
    // all'avvio si chiede il PIN anche per restare nell'account in uso
    if (a.pin && (id !== reg().active || startup || then !== 'enter')) go({ kind: 'pin', id, then });
    else void afterPin({ kind: 'pin', id, then });
  };

  dialog.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const row = el.closest<HTMLElement>('[data-account]');
    const me = activeAccount(reg());
    if (row) needPin(row.dataset.account!, 'enter');
    else if (el.closest('[data-account-new]')) go({ kind: 'new' });
    else if (el.closest('[data-account-login]')) go({ kind: 'login' });
    else if (el.closest('[data-account-cloud-show]') && me.cloud) go({ kind: 'code', code: me.cloud.code, name: label(me, reg()), then: 'list' });
    else if (el.closest('[data-account-cloud-stop]')) {
      setAccountCloud(store(), me.id, null);
      render();
    } else if (el.closest('[data-account-cloud-start]')) {
      void import('../net/cloudSave').then((m) => {
        const code = m.newCloudCode();
        const res = setAccountCloud(store(), me.id, { code, synced: 0, hash: '' });
        if (res.code !== 'ok') {
          error = errorText(res.code);
          return render();
        }
        void import('./cloudSync').then((c) => c.startCloudSync());
        go({ kind: 'code', code, name: label(me, reg()), then: 'list' });
      });
    } else if (el.closest('[data-account-copy]') && step.kind === 'code') {
      const btn = el.closest<HTMLButtonElement>('[data-account-copy]')!;
      void navigator.clipboard?.writeText(step.code).then(() => (btn.textContent = at('copied'))).catch(() => {});
    }
    else if (el.closest('[data-account-rename]')) go({ kind: 'rename' });
    else if (el.closest('[data-account-pin]')) (me.pin ? needPin(me.id, 'changePin') : go({ kind: 'newPin' }));
    else if (el.closest('[data-account-nopin]')) needPin(me.id, 'removePin');
    else if (el.closest('[data-account-delete]')) needPin(me.id, 'delete');
    else if (el.closest('[data-account-back]')) go({ kind: 'list' });
    else if (el.closest('[data-account-close]')) dialog.close();
    else if (el.closest('[data-account-delete-yes]') && step.kind === 'delete') {
      const res = removeAccount(store(), step.id);
      if (res.code === 'ok') reload();
      else {
        error = errorText(res.code);
        render();
      }
    }
  });

  dialog.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const value = (n: string) => (form.elements.namedItem(n) as HTMLInputElement | null)?.value.trim() ?? '';
    const kind = form.dataset.accountForm;
    void (async () => {
      const r = reg();
      if (kind === 'pin' && step.kind === 'pin') {
        const a = r.accounts.find((x) => x.id === (step as { id: string }).id);
        if (a && (await checkPin(a, value('pin')))) return afterPin(step);
        error = at('pinWrong');
        return render();
      }
      if (kind === 'new' || kind === 'newPin') {
        const pin = value('pin');
        if (pin && !validPin(pin)) {
          error = at('pinBad');
          return render();
        }
        if (kind === 'newPin') {
          const res = setAccountPin(store(), r.active, pin ? await makePin(pin) : null);
          if (res.code !== 'ok') error = errorText(res.code);
          step = { kind: 'list' };
          return render();
        }
        const name = value('name');
        if (findByName(r, name)) {
          error = at('nameTaken');
          return render();
        }
        // un amico che giocava già con questo nome ritrova i suoi traguardi nel nuovo account
        const friend = loadFriends()[nameKey(name)];
        const seed = friend ? { [KEYS.profile]: JSON.stringify(friend.progress) } : undefined;
        const wantsCloud = (form.elements.namedItem('cloud') as HTMLInputElement | null)?.checked;
        const code = wantsCloud ? (await import('../net/cloudSave')).newCloudCode() : '';
        const res = createAccount(store(), name, { pin: pin ? await makePin(pin) : undefined, seed, cloud: code ? { code, synced: 0, hash: '' } : undefined });
        // con la copia in rete si mostra prima il codice da salvare
        if (res.code === 'ok') return code ? go({ kind: 'code', code, name: cleanName(name), then: 'reload' }) : reload();
        error = errorText(res.code);
        return render();
      }
      if (kind === 'code' && step.kind === 'code') {
        // dopo l'invio del modulo il portachiavi del telefono propone di salvare nome e codice
        if (step.then === 'reload') return reload();
        return go({ kind: 'list' });
      }
      if (kind === 'login') {
        const name = cleanName(value('name'));
        const m = await import('../net/cloudSave');
        if (!m.validCode(value('code'))) {
          error = at('badCode');
          return render();
        }
        const code = m.cleanCode(value('code')).match(/.{5}/g)!.join('-');
        error = at('searching');
        render();
        const p = await m.downloadPayload(code).catch(() => null);
        if (!p) {
          error = at('notFound');
          return render();
        }
        const c = await import('./cloudSync');
        const r2 = reg();
        const same = findByName(r2, name || p.name);
        if (same?.cloud && m.cleanCode(same.cloud.code) === m.cleanCode(code)) {
          // l'account c'è già su questo dispositivo: ci si entra e all'avvio arriva la copia nuova
          const sw = same.id === r2.active ? { code: 'ok' as const } : switchAccount(store(), same.id);
          if (sw.code === 'ok') return reload();
          error = errorText(sw.code);
          return render();
        }
        const res = createAccount(store(), name || p.name, { pin: p.pin, seed: p.data, cloud: { code, synced: p.saved, hash: c.payloadHash(p) } });
        if (res.code !== 'ok') {
          error = errorText(res.code);
          return render();
        }
        c.applyPayload(store(), p);
        // su un dispositivo nuovo l'account "senza nome" creato da solo e mai usato non serve più
        const old = r2.accounts.find((x) => x.id === r2.active);
        if (old?.auto && !old.cloud && !readBundle(store(), old.id)?.[KEYS.profile]) removeAccount(store(), old.id);
        return reload();
      }
      if (kind === 'rename') {
        const res = renameAccount(store(), r.active, value('name'));
        // il nome nuovo va anche al primo posto della schermata iniziale
        if (res.code === 'ok') return reload();
        error = errorText(res.code);
        render();
      }
    })();
  });

  // all'avvio, con un PIN sull'account in uso, la finestra non si chiude senza scegliere
  dialog.addEventListener('cancel', (e) => {
    if (step.kind !== 'list') {
      e.preventDefault();
      go({ kind: 'list' });
    } else if (startup && activeAccount(reg()).pin) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    if (startup) {
      try {
        sessionStorage.setItem(CHOSEN, '1');
      } catch {
        /* ignora */
      }
    }
    dialog.remove();
  });
  render();
  dialog.showModal();
}

// All'avvio: se sul dispositivo giocano più persone, si chiede chi gioca (una volta per scheda).
export function askWhoPlays(): void {
  const r = loadRegistry(store());
  if (!r || r.accounts.length < 2) return;
  try {
    if (sessionStorage.getItem(CHOSEN)) return;
  } catch {
    /* ignora */
  }
  // dopo la schermata di caricamento e le altre finestre (benvenuto, novità)
  const wait = () => {
    const splash = document.querySelector('#splash');
    if ((splash && !splash.classList.contains('hide')) || document.querySelector('dialog[open]')) setTimeout(wait, 250);
    else openAccounts(true);
  };
  wait();
}

// Pulsante dell'account sotto il titolo della schermata iniziale (setup.ts lascia il posto vuoto).
let askedWho = false;
export function mountAccountBar(): void {
  const bar = document.querySelector<HTMLElement>('[data-account-bar]');
  if (!bar) return;
  const r = loadRegistry(store());
  const a = r ? activeAccount(r) : null;
  const look = setupLooks[0];
  const name = a && !a.auto ? a.name : (ownerName() ?? at('me'));
  bar.innerHTML = `<button type="button" class="account-chip" aria-haspopup="dialog" aria-label="${escapeHtml(at('chip', { name }))}">
    <span class="account-face" style="--c:${escapeHtml(look.color)}" aria-hidden="true">${characterImg(characterDef(look.character).id)}</span>
    <span class="account-chip-name">${escapeHtml(name)}</span><small>${at(r && r.accounts.length > 1 ? 'switch' : 'add')}</small></button>`;
  bar.querySelector('button')!.addEventListener('click', () => openAccounts());
  try {
    if (sessionStorage.getItem('sdrogopoli-account-arrivato')) {
      sessionStorage.removeItem('sdrogopoli-account-arrivato');
      bar.insertAdjacentHTML('beforeend', `<p class="account-pulled" role="status">${at('pulled')}</p>`);
    }
  } catch {
    /* ignora */
  }
  if (a?.cloud) void import('./cloudSync').then((m) => m.startCloudSync());
  // all'avvio, se sul dispositivo giocano più persone: "Chi gioca?" (una volta per scheda)
  if (!askedWho) {
    askedWho = true;
    askWhoPlays();
  }
}
