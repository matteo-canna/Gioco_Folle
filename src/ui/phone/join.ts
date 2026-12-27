// Chi entra dal QR o dal link: una sola domanda per volta. Prima "chi sei?" (nome e pedina, tutto in
// una schermata con il pulsante sempre in vista), poi l'attesa con chi è già al tavolo.
import type { Appearance } from '../../engine';
import type { LobbyHandlers, LobbyView } from '../online';
import { DEFAULT_BOARD } from '../../data';
import { boardTitle, t } from '../../i18n';
import { CHARACTERS, characterArt, characterDef, characterImg } from '../characters';
import { toolIcon } from '../mapTools';
import { readPref, writePref } from '../prefs';
import { escapeHtml as E } from '../view';
import { px } from './texts';
import './join.css';

let look: Appearance;
// la pedina toccata con il dito resta quella; finché non si tocca niente, il gioco evita i doppioni
let picked = false;
// Chi ha già giocato da questo telefono entra subito, con il nome e la pedina dell'ultima volta.
// Vale una volta per tavolo: poi "Cambia nome o pedina" riapre la scelta.
let entered = false;
const PIECE = 'sdrogopoli-pedina-online';
let handlers: LobbyHandlers;

export function renderJoin(app: HTMLElement, view: LobbyView, h: LobbyHandlers): void {
  look = view.look;
  picked = entered = false;
  handlers = h;
  app.innerHTML = `
    <main class="lobby join">
      <header class="join-top">
        <strong>Gioco Folle!</strong>
        <span data-table-code>${px('code', { code: view.code })}</span>
        <button type="button" data-lobby-leave aria-label="${E(px('leave'))}">${toolIcon('close')}</button>
      </header>
      <div class="join-page">
        <div class="join-title"><h1 data-join-title></h1><p data-join-text></p></div>
        <section class="join-me">
          <img class="join-piece" data-join-piece alt="" draggable="false">
          <div class="join-id">
            <label for="join-name">${px('name')}</label>
            <input id="join-name" maxlength="20" value="${E(view.name)}" placeholder="${E(t('online.guestName'))}" data-lobby-name autocomplete="nickname" autocapitalize="words" enterkeyhint="done">
            <p data-join-role></p>
          </div>
        </section>
        <section class="join-pieces" aria-labelledby="join-pieces-title">
          <h2 id="join-pieces-title">${px('pick')}</h2>
          <div class="join-grid" role="radiogroup" aria-labelledby="join-pieces-title">
            ${CHARACTERS.map((c) => `<button type="button" role="radio" data-lobby-character="${c.id}">${characterImg(c.id)}</button>`).join('')}
          </div>
        </section>
        <section class="join-table" aria-labelledby="join-table-title">
          <h2 id="join-table-title">${px('at')}</h2>
          <div data-lobby-members></div>
        </section>
        <details class="join-privacy"><summary>${toolIcon('lock')} ${px('privacy')}</summary>
          <p>${t('lobby.privacy1')} <strong>${t('lobby.privacyIp')}</strong>. ${t('lobby.privacy2')}</p>
          <p>${t('lobby.privacy3')}</p>
        </details>
      </div>
      <footer class="join-foot">
        <p role="status" aria-live="polite" data-lobby-status></p>
        <div data-lobby-controls></div>
      </footer>
    </main>`;
  const main = app.querySelector<HTMLElement>('.join')!;
  const input = main.querySelector<HTMLInputElement>('[data-lobby-name]')!;
  const myName = () => input.value.trim() || view.name || t('online.guestName');
  input.addEventListener('change', () => h.onProfile(myName(), look));
  // "Fine" sulla tastiera la chiude, così si rivedono le pedine
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });
  main.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.lobbyCharacter) {
      picked = true;
      choose(main, b.dataset.lobbyCharacter);
      writePref(PIECE, look.character);
      h.onProfile(myName(), look);
    } else if (b.hasAttribute('data-ready')) {
      h.onReady(b.getAttribute('aria-pressed') !== 'true');
      main.querySelector('.join-page')!.scrollTop = 0;
    } else if (b.hasAttribute('data-lobby-leave')) h.onLeave();
  });
  updateJoin(app, view);
}

function choose(main: ParentNode, id: string): void {
  look = { ...look, character: id, item: '' };
  paint(main);
}

function paint(main: ParentNode): void {
  const def = characterDef(look.character);
  const img = main.querySelector<HTMLImageElement>('[data-join-piece]')!;
  if (!img.src.endsWith(characterArt(def.id))) img.src = characterArt(def.id);
  main.querySelector('[data-join-role]')!.textContent = def.label;
  main.querySelectorAll('[data-lobby-character]').forEach((x) => x.setAttribute('aria-checked', String((x as HTMLElement).dataset.lobbyCharacter === def.id)));
}

// Aggiorna quello che cambia senza toccare il nome che si sta scrivendo.
export function updateJoin(app: HTMLElement, view: LobbyView): void {
  const main = app.querySelector<HTMLElement>('.join');
  if (!main) return;
  const input = main.querySelector<HTMLInputElement>('[data-lobby-name]')!;
  const others = view.members.filter((m) => m.id !== view.meId);
  const owner = (id: string) => others.find((m) => m.look?.character === id);
  if (view.locked) {
    look = view.look;
    input.value = view.name;
  } else if (view.connected && !entered) {
    entered = true;
    const saved = readPref(PIECE);
    const free = CHARACTERS.find((c) => !owner(c.id));
    if (saved && CHARACTERS.some((c) => c.id === saved)) look = { ...look, character: saved, item: '' };
    if (owner(look.character) && free) look = { ...look, character: free.id, item: '' };
    // senza un nome (o se al tavolo c'è già qualcuno con lo stesso) si chiede "Chi sei?"
    const name = view.name.trim();
    const known = !!name && name !== t('online.guestName') && !others.some((m) => m.name === name);
    queueMicrotask(() => {
      handlers.onProfile(name || t('online.guestName'), look);
      if (known) handlers.onReady(true);
    });
  } else if (view.connected && !view.ready && !picked) {
    // due telefoni partono con la stessa pedina: chi è arrivato dopo prende la prima libera
    const me = view.members.findIndex((m) => m.id === view.meId);
    const free = CHARACTERS.find((c) => !owner(c.id));
    if (free && me > 0 && view.members.slice(0, me).some((m) => m.look?.character === look.character)) {
      picked = true;
      look = { ...look, character: free.id, item: '' };
      queueMicrotask(() => handlers.onProfile(input.value.trim() || view.name || t('online.guestName'), look));
    }
  }
  input.disabled = !!view.locked;
  main.classList.toggle('is-ready', view.ready);
  main.classList.toggle('is-locked', !!view.locked);
  const shown = input.value.trim() || view.name || t('online.guestName');
  main.querySelector('[data-join-title]')!.textContent = view.ready ? px('wait', { name: shown }) : px('hi');
  main.querySelector('[data-join-text]')!.textContent = view.ready ? px('waitText') : view.locked ? px('locked') : px('hiText');
  paint(main);
  main.querySelectorAll<HTMLButtonElement>('[data-lobby-character]').forEach((b) => {
    const id = b.dataset.lobbyCharacter!;
    const by = id === look.character ? undefined : owner(id);
    b.disabled = !!view.locked || !!by;
    b.classList.toggle('taken', !!by);
    b.setAttribute('aria-label', characterDef(id).label + (by ? `, ${px('taken', { name: by.name })}` : ''));
  });

  const list = main.querySelector('[data-lobby-members]')!;
  const html = view.connected
    ? `<ul>${view.members.map((m) => `<li style="--c:${E(m.look?.color ?? '#6b4456')}">
        ${m.host && !m.look ? toolIcon('grid') : characterImg(characterDef(m.look?.character ?? '').id)}
        <span><b>${E(m.name)}${m.id === view.meId ? ` (${px('you')})` : ''}</b><small class="${m.ready && !m.host ? 'ok' : ''}">${m.host ? px('host') : m.ready ? px('isReady') : px('choosing')}</small></span></li>`).join('')}
      ${Array.from({ length: view.computers }, (_, i) => `<li>${toolIcon('bot')}<span><b>Computer ${i + 1}</b><small class="ok">${px('isReady')}</small></span></li>`).join('')}</ul>
      <p class="join-board">${px('board', { board: E(boardTitle(view.boardId ?? DEFAULT_BOARD)) })}</p>`
    : `<p class="join-board">${px('connectingText')}</p>`;
  if (list.innerHTML !== html) list.innerHTML = html;

  main.querySelector('[data-lobby-status]')!.textContent = view.status;
  main.querySelector('[data-lobby-controls]')!.innerHTML = view.connected
    ? `<button type="button" class="${view.ready ? '' : 'go'}" data-ready aria-pressed="${view.ready}">${view.ready ? px(view.locked ? 'notReady' : 'change') : px('ready')}</button>`
    : view.status ? `<button type="button" data-lobby-leave>${px('otherCode')}</button>` : `<p class="join-wait"><i aria-hidden="true"></i>${px('connecting')}</p>`;
}
