// Primo avvio guidato: la prima volta che si apre il gioco, tre schermate brevi (chi gioca, su quale
// tabellone, via!) compilano la schermata iniziale e fanno partire la partita. "Vedi tutte le opzioni"
// chiude la guida e lascia la schermata completa. Non torna più dopo la prima volta.
import { t, type MsgKey } from '../i18n';
import { readPref, writePref } from './prefs';
import { escapeHtml } from './view';

export const WELCOME_KEY = 'sdrogopoli-benvenuto';
export const OPPONENTS = ['1', '2', '3', 'friend'] as const;
export type Opponents = (typeof OPPONENTS)[number];

// Primo avvio: nel browser non c'è ancora niente del gioco (né partite, né impostazioni, né profilo).
export function isFirstLaunch(storage: Pick<Storage, 'length' | 'key'> | null = safeStorage()): boolean {
  if (readPref(WELCOME_KEY)) return false;
  if (!storage) return false;
  for (let i = 0; i < storage.length; i++) if (storage.key(i)?.startsWith('sdrogopoli-')) return false;
  return true;
}

function safeStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export interface WelcomeChoice {
  name: string;
  opponents: Opponents;
  board: string;
}

// Scrive le scelte nella schermata iniziale: nome, avversari (computer normali o un amico) e tabellone.
export function applyWelcome(form: HTMLFormElement, c: WelcomeChoice): void {
  const set = (sel: string, v: string) => {
    const el = form.querySelector<HTMLInputElement | HTMLSelectElement>(sel);
    if (!el) return;
    el.value = v;
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  };
  if (c.name.trim()) set('input[name=p0]', c.name.trim().slice(0, 16));
  const rows = [...form.querySelectorAll<HTMLElement>('.setup-row')];
  const bots = c.opponents === 'friend' ? 0 : Number(c.opponents);
  for (let i = 1; i < 4; i++) {
    if (rows[i]) rows[i].hidden = i > Math.max(bots, 1);
    if (c.opponents === 'friend') {
      set(`input[name=p${i}]`, i === 1 ? t('setup.playerN', { n: 2 }) : '');
      set(`select[name=t${i}]`, 'human');
    } else {
      set(`input[name=p${i}]`, i <= bots ? (i === 1 ? 'Computer' : `Computer ${i}`) : '');
      set(`select[name=t${i}]`, 'normale');
    }
  }
  const board = form.querySelector<HTMLInputElement>(`input[name=board][value="${CSS.escape(c.board)}"]`);
  if (board && !board.checked) {
    board.checked = true;
    board.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

// Apre la guida. onStart riceve le scelte quando si preme "Inizia la partita".
export function openWelcome(form: HTMLFormElement, onStart: (c: WelcomeChoice) => void): void {
  const boards = [...form.querySelectorAll<HTMLInputElement>('input[name=board]')].map((input) => {
    const label = input.closest('label')!;
    return { id: input.value, title: label.querySelector('strong')?.textContent ?? input.value, art: label.querySelector('img')?.getAttribute('src') ?? '' };
  });
  const choice: WelcomeChoice = { name: '', opponents: '1', board: form.querySelector<HTMLInputElement>('input[name=board]:checked')?.value ?? boards[0]?.id ?? '' };
  let step = 0;
  const dialog = document.createElement('dialog');
  dialog.className = 'welcome-dialog';
  dialog.setAttribute('aria-labelledby', 'welcome-title');
  document.body.append(dialog);
  const done = () => writePref(WELCOME_KEY, '1');
  const dots = () => `<p class="welcome-steps" aria-label="${t('welcome.step', { n: step + 1, all: 3 })}">${[0, 1, 2].map((i) => `<span class="${i === step ? 'on' : ''}"></span>`).join('')}</p>`;
  const draw = () => {
    const body =
      step === 0
        ? `<h2 id="welcome-title">${t('welcome.hello')}</h2>
           <p>${t('welcome.intro')}</p>
           <label class="welcome-field">${t('welcome.name')}<input name="welcomeName" maxlength="16" autocomplete="nickname" value="${escapeHtml(choice.name)}" placeholder="${t('setup.playerN', { n: 1 })}"></label>
           <fieldset class="welcome-choices"><legend>${t('welcome.against')}</legend>
             ${OPPONENTS.map((o) => `<label class="welcome-choice"><input type="radio" name="welcomeOpp" value="${o}" ${o === choice.opponents ? 'checked' : ''}><span>${t(`welcome.opp.${o}` as MsgKey)}</span></label>`).join('')}
           </fieldset>`
        : step === 1
          ? `<h2 id="welcome-title">${t('welcome.board')}</h2>
             <div class="welcome-boards">${boards
               .map((b) => `<label class="welcome-board"><input type="radio" name="welcomeBoard" value="${escapeHtml(b.id)}" ${b.id === choice.board ? 'checked' : ''}>${b.art ? `<img src="${b.art}" alt="" loading="lazy">` : ''}<span>${escapeHtml(b.title)}</span></label>`)
               .join('')}</div>`
          : `<h2 id="welcome-title">${t('welcome.ready')}</h2>
             <p>${t('welcome.readyText', { name: escapeHtml(choice.name.trim() || t('setup.playerN', { n: 1 })), board: escapeHtml(boards.find((b) => b.id === choice.board)?.title ?? '') })}</p>
             <p class="hint">${t('welcome.tips')}</p>`;
    dialog.innerHTML = `<form method="dialog" class="welcome-form">
        ${dots()}
        ${body}
        <div class="welcome-buttons">
          ${step > 0 ? `<button type="button" data-welcome="back">${t('welcome.back')}</button>` : ''}
          ${step < 2 ? `<button type="button" class="primary" data-welcome="next">${t('welcome.next')}</button>` : `<button type="button" class="primary" data-welcome="start">${t('setup.start')}</button>`}
        </div>
        <button type="button" class="link" data-welcome="skip">${t('welcome.skip')}</button>
      </form>`;
    dialog.querySelector<HTMLElement>('input[name=welcomeName], [data-welcome=next], [data-welcome=start]')?.focus();
  };
  const read = () => {
    const name = dialog.querySelector<HTMLInputElement>('input[name=welcomeName]');
    if (name) choice.name = name.value;
    const opp = dialog.querySelector<HTMLInputElement>('input[name=welcomeOpp]:checked');
    if (opp) choice.opponents = opp.value as Opponents;
    const b = dialog.querySelector<HTMLInputElement>('input[name=welcomeBoard]:checked');
    if (b) choice.board = b.value;
  };
  dialog.addEventListener('click', (e) => {
    const what = (e.target as HTMLElement).closest<HTMLElement>('[data-welcome]')?.dataset.welcome;
    if (!what) return;
    read();
    if (what === 'next') step = Math.min(2, step + 1);
    else if (what === 'back') step = Math.max(0, step - 1);
    else {
      done();
      dialog.close();
      if (what === 'start') onStart(choice);
      return;
    }
    draw();
  });
  // Invio nel campo del nome va avanti invece di chiudere la finestra
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).matches('input[name=welcomeName]')) {
      e.preventDefault();
      dialog.querySelector<HTMLButtonElement>('[data-welcome=next]')?.click();
    }
  });
  dialog.addEventListener('close', () => {
    done();
    dialog.remove();
  });
  draw();
  dialog.showModal();
}
