// Il "giocatore uno" (chi tiene la partita su questo schermo, o chi ha creato il tavolo online)
// gestisce i posti di tutti:
// - durante la partita: nome, personaggio, persona o computer (con livello) e "togli dalla partita";
// - nella sala d'attesa online: nome e personaggio di un ospite, o toglierlo dal tavolo.
// Il modulo (con testi e stile suoi) si scarica solo quando serve: l'avvio resta leggero.
// Importa le regole delle mosse dei posti, così sono pronte prima della prima mossa.
import '../engine/seatRules';
import type { Appearance, BotLevel, GameState, SeatAction } from '../engine';
import { BOT_STYLES } from '../engine';
import { CHARACTERS, characterImg } from './characters';
import { escapeHtml } from './view';
import { toolIcon } from './mapTools';
import { getLang, type Lang } from '../i18n';

const TEXTS: Record<Lang, Record<string, string>> = {
  it: {
    title: 'Giocatori',
    intro: 'Da qui chi tiene la partita cambia nome, personaggio e chi gioca ogni posto, o toglie un giocatore.',
    name: 'Nome',
    character: 'Personaggio',
    control: 'Chi gioca',
    person: 'Persona',
    facile: 'Computer facile',
    normale: 'Computer normale',
    difficile: 'Computer difficile',
    remove: 'Togli dalla partita',
    removeSure: 'Sicuro? Tocca di nuovo',
    removeHint: 'Le sue proprietà tornano alla banca, libere da comprare, e i suoi soldi spariscono. Non si può annullare.',
    removed: 'Fuori dalla partita',
    you: 'questo schermo',
    noStats: 'Dopo aver tolto un giocatore la partita non conta per traguardi e carriera.',
    close: 'Chiudi',
    member: 'Ospite al tavolo',
    save: 'Salva',
    kick: 'Togli dal tavolo',
    kickHint: 'Il suo dispositivo esce dal tavolo e non può rientrare in questa partita.',
  },
  en: {
    title: 'Players',
    intro: 'Here whoever runs the game changes the name, character and who plays each seat, or removes a player.',
    name: 'Name',
    character: 'Character',
    control: 'Played by',
    person: 'Person',
    facile: 'Easy computer',
    normale: 'Normal computer',
    difficile: 'Hard computer',
    remove: 'Remove from the game',
    removeSure: 'Sure? Tap again',
    removeHint: 'Their properties go back to the bank, free to buy, and their money disappears. This cannot be undone.',
    removed: 'Out of the game',
    you: 'this screen',
    noStats: 'After removing a player the game does not count for achievements and career.',
    close: 'Close',
    member: 'Guest at the table',
    save: 'Save',
    kick: 'Remove from the table',
    kickHint: 'Their device leaves the table and cannot come back to this game.',
  },
  es: {
    title: 'Jugadores',
    intro: 'Desde aquí quien lleva la partida cambia el nombre, el personaje y quién juega cada puesto, o quita a un jugador.',
    name: 'Nombre',
    character: 'Personaje',
    control: 'Quién juega',
    person: 'Persona',
    facile: 'Ordenador fácil',
    normale: 'Ordenador normal',
    difficile: 'Ordenador difícil',
    remove: 'Quitar de la partida',
    removeSure: '¿Seguro? Toca otra vez',
    removeHint: 'Sus propiedades vuelven a la banca, libres para comprar, y su dinero desaparece. No se puede deshacer.',
    removed: 'Fuera de la partida',
    you: 'esta pantalla',
    noStats: 'Después de quitar a un jugador la partida no cuenta para logros y carrera.',
    close: 'Cerrar',
    member: 'Invitado en la mesa',
    save: 'Guardar',
    kick: 'Quitar de la mesa',
    kickHint: 'Su dispositivo sale de la mesa y no puede volver a esta partida.',
  },
};
function tx(key: string): string {
  return TEXTS[getLang()]?.[key] ?? TEXTS.it[key];
}

const LEVELS: BotLevel[] = ['facile', 'normale', 'difficile'];

// Cosa si può fare su un posto (online il posto di chi ha creato il tavolo resta una persona).
export interface SeatLimits {
  control: boolean;
  remove: boolean;
}

export interface SeatsPanel {
  state: () => GameState | null;
  limits: (seat: number) => SeatLimits;
  // posto giocato da questo schermo (si segna nell'elenco), se ce n'è uno solo
  mine?: number | null;
  // applica la mossa: restituisce il testo dell'errore, o null
  apply: (action: SeatAction) => string | null;
}

function characterOptions(selected: string): string {
  return CHARACTERS.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('');
}

function newDialog(cls: string): HTMLDialogElement {
  injectStyle();
  document.querySelector(`.${cls}`)?.remove();
  const d = document.createElement('dialog');
  d.className = `seat-admin ${cls}`;
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  return d;
}

// Pannello "Giocatori" durante la partita.
export function openSeatsPanel(p: SeatsPanel): void {
  const d = newDialog('seats-panel');
  let error = '';
  let confirm: number | null = null;
  const draw = () => {
    const s = p.state();
    if (!s) return d.close();
    const anyLeft = s.players.some((pl) => pl.left);
    d.innerHTML = `<h2 id="seats-title">${toolIcon('pawn')} ${tx('title')}</h2>
      <p class="hint">${tx('intro')}</p>
      <ul class="seat-admin-list">${s.players.map((pl) => {
        if (pl.bankrupt) return `<li class="out" style="--c:${pl.appearance?.color ?? 'var(--line)'}">${characterImg(pl.appearance?.character ?? '', 'chip-img')} <strong>${escapeHtml(pl.name)}</strong> <small>${pl.left ? tx('removed') : ''}</small></li>`;
        const lim = p.limits(pl.id);
        const control = pl.isBot ? (pl.bot?.level ?? 'normale') : 'human';
        return `<li style="--c:${pl.appearance?.color ?? 'var(--line)'}" data-seat="${pl.id}">
          <span class="seat-admin-face">${characterImg(pl.appearance?.character ?? '', 'chip-img')}</span>
          <label>${tx('name')}${pl.id === p.mine ? ` <small>(${tx('you')})</small>` : ''}<input maxlength="16" value="${escapeHtml(pl.name)}" data-seat-name></label>
          <label>${tx('character')}<select data-seat-character>${characterOptions(pl.appearance?.character ?? '')}</select></label>
          <label>${tx('control')}<select data-seat-control ${lim.control ? '' : 'disabled'}>
            <option value="human" ${control === 'human' ? 'selected' : ''}>${tx('person')}</option>
            ${LEVELS.map((l) => `<option value="${l}" ${control === l ? 'selected' : ''}>${tx(l)}</option>`).join('')}
          </select></label>
          ${lim.remove ? `<button type="button" class="seat-admin-remove ${confirm === pl.id ? 'sure' : ''}" data-seat-remove>${toolIcon('close')} ${confirm === pl.id ? tx('removeSure') : tx('remove')}</button>` : ''}
        </li>`;
      }).join('')}</ul>
      <p class="hint">${tx('removeHint')}${anyLeft ? '' : ` ${tx('noStats')}`}</p>
      <p class="error" role="alert">${escapeHtml(error)}</p>
      <form method="dialog" class="seat-admin-buttons"><button class="primary">${tx('close')}</button></form>`;
    d.setAttribute('aria-labelledby', 'seats-title');
  };
  const run = (action: SeatAction) => {
    error = p.apply(action) ?? '';
    confirm = null;
    draw();
  };
  const seatOf = (el: Element) => Number(el.closest<HTMLElement>('[data-seat]')?.dataset.seat);
  d.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const seat = seatOf(el);
    const pl = p.state()?.players[seat];
    if (!pl) return;
    if (el.matches('[data-seat-name]')) {
      if (el.value.trim() && el.value.trim() !== pl.name) run({ type: 'editPlayer', playerId: seat, name: el.value });
      else el.value = pl.name;
    } else if (el.matches('[data-seat-character]')) {
      const look: Appearance = { ...(pl.appearance ?? { color: '#888888', hat: false, cape: false, item: '', character: el.value }), character: el.value, item: '' };
      run({ type: 'editPlayer', playerId: seat, appearance: look });
    } else if (el.matches('[data-seat-control]')) {
      if (el.value === 'human') run({ type: 'editPlayer', playerId: seat, isBot: false });
      else run({ type: 'editPlayer', playerId: seat, isBot: true, bot: { level: el.value as BotLevel, style: pl.bot?.style ?? BOT_STYLES[seat % BOT_STYLES.length].id } });
    }
  });
  d.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-seat-remove]');
    if (!b) return;
    const seat = seatOf(b);
    if (confirm !== seat) {
      confirm = seat;
      draw();
      d.querySelector<HTMLElement>(`[data-seat="${seat}"] [data-seat-remove]`)?.focus();
      return;
    }
    run({ type: 'removePlayer', playerId: seat });
  });
  draw();
  d.showModal();
}

// Nella sala d'attesa online: nome e personaggio di un ospite, oppure toglierlo dal tavolo.
export function openMemberEditor(m: { name: string; look: Appearance | null }, h: { save: (name: string, look: Appearance | null) => void; kick: () => void }): void {
  const d = newDialog('member-editor');
  let sure = false;
  d.setAttribute('aria-labelledby', 'member-title');
  d.innerHTML = `<h2 id="member-title">${toolIcon('pawn')} ${tx('member')}</h2>
    <label>${tx('name')}<input maxlength="20" value="${escapeHtml(m.name)}" data-member-name></label>
    <label>${tx('character')}<select data-member-character>${characterOptions(m.look?.character ?? '')}</select></label>
    <div class="seat-admin-buttons">
      <button type="button" class="seat-admin-remove" data-member-kick>${toolIcon('close')} ${tx('kick')}</button>
      <button type="button" class="primary" data-member-save>${tx('save')}</button>
    </div>
    <p class="hint">${tx('kickHint')}</p>`;
  d.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.hasAttribute('data-member-save')) {
      const name = d.querySelector<HTMLInputElement>('[data-member-name]')!.value.trim() || m.name;
      const character = d.querySelector<HTMLSelectElement>('[data-member-character]')!.value;
      // senza un aspetto il tavolo dà il colore del posto (cleanLook)
      h.save(name, { ...(m.look ?? { color: '', hat: false, cape: false }), character, item: '' } as Appearance);
      d.close();
    } else if (b.hasAttribute('data-member-kick')) {
      if (!sure) {
        sure = true;
        b.classList.add('sure');
        b.lastChild!.textContent = ` ${tx('removeSure')}`;
        return;
      }
      h.kick();
      d.close();
    }
  });
  d.showModal();
}

function injectStyle(): void {
  if (document.getElementById('seat-admin-style')) return;
  const st = document.createElement('style');
  st.id = 'seat-admin-style';
  st.textContent = `
.seat-admin { width: min(94vw, 640px); max-height: min(92dvh, 900px); border: none; border-radius: var(--radius-l, 16px); padding: 18px 20px;
  background: var(--panel); color: var(--ink); box-shadow: var(--shadow); }
.seat-admin::backdrop { background: rgba(0,0,0,.45); }
.seat-admin h2 { margin: 0 0 6px; font-family: var(--font-title, inherit); display: flex; gap: 8px; align-items: center; }
.seat-admin label { display: grid; gap: 2px; font-size: .82rem; font-weight: 600; }
.seat-admin input, .seat-admin select { min-height: 40px; font-size: 1rem; }
.member-editor { width: min(94vw, 400px); }
.member-editor > label { margin: 10px 0; }
.seat-admin-list { list-style: none; margin: 10px 0; padding: 0; display: grid; gap: 8px; }
.seat-admin-list li { display: grid; grid-template-columns: 40px minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr); gap: 8px; align-items: end;
  padding: 8px 10px; border-radius: 12px; background: rgba(127,127,127,.14); color: inherit; border-left: 6px solid var(--c); }
.seat-admin-list li.out { display: flex; align-items: center; opacity: .65; }
.seat-admin-face .chip-img, .seat-admin-list .chip-img { width: 36px; height: 36px; }
.seat-admin-remove { grid-column: 2 / -1; justify-self: start; min-height: 40px; padding: 6px 12px; border-radius: 12px;
  border: 2px solid var(--danger, #b3261e); background: transparent; color: var(--danger, #b3261e); font-weight: 700; display: inline-flex; gap: 6px; align-items: center; }
.seat-admin-remove.sure { background: var(--danger, #b3261e); color: #fff; }
.seat-admin .error:empty { display: none; }
.seat-admin .error { color: var(--danger, #b3261e); font-weight: 600; }
.seat-admin-buttons { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; margin-top: 8px; }
@media (max-width: 560px) {
  .seat-admin-list li { grid-template-columns: 40px minmax(0,1fr); }
  .seat-admin-list li > label:not(:first-of-type) { grid-column: 2; }
}`;
  document.head.append(st);
}
