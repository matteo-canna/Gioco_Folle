import { boardChoice } from '../data';
import type { BoardData } from '../engine';
import { getLang, t } from '../i18n';
import { boardThumb } from './boardArt';
import { toolIcon } from './mapTools';
import { escapeHtml } from './view';
import css from './styles/boardStudio.css?inline';

const copy = {
  it: {
    find: 'Nome o numero', empty: 'Nessuna casella trovata', reset: 'Mostra tutte',
    rent: 'Gli affitti si aggiornano con il prezzo.', duplicate: 'Crea una copia',
    discard: 'Vuoi scartare le modifiche non salvate?', remove: 'Vuoi eliminare questo tabellone dal Mac?',
    local: 'Salvato su questo Mac', fresh: 'Nuovo tabellone', imported: 'Da file', salary: 'Bonus'
  },
  en: {
    find: 'Name or number', empty: 'No matching spaces', reset: 'Show all',
    rent: 'Rents change with the price.', duplicate: 'Make a copy',
    discard: 'Discard unsaved changes?', remove: 'Delete this board from your Mac?',
    local: 'Saved on this Mac', fresh: 'New board', imported: 'From file', salary: 'Bonus'
  },
  es: {
    find: 'Nombre o número', empty: 'No hay casillas coincidentes', reset: 'Ver todas',
    rent: 'Los alquileres cambian con el precio.', duplicate: 'Crear una copia',
    discard: '¿Descartar los cambios sin guardar?', remove: '¿Eliminar este tablero del Mac?',
    local: 'Guardado en este Mac', fresh: 'Nuevo tablero', imported: 'Desde archivo', salary: 'Bonificación'
  }
};
export const studioText = () => copy[getLang()];

// Conserva gli stessi input, validatori e azioni dell'editor. Solo il laboratorio
// monta la vista a due colonne. I listener appartengono al contenuto sostituibile.
export function mountStudio(dialog: HTMLDialogElement, data: BoardData, base: string, editing: boolean) {
  const ui = studioText();
  const part = <T extends HTMLElement = HTMLElement>(q: string) => dialog.querySelector<T>(q)!;
  const form = part<HTMLFormElement>('[data-be-form]');
  const fields = form.querySelectorAll('.be-field');
  const template = part('.be-field');
  const groups = part<HTMLUListElement>('.be-groups');
  const spaces = part<HTMLOListElement>('.be-spaces');
  const title = part('#be-title'), actions = part('.be-actions');
  const message = part('.be-status'), check = part('.be-check'), link = part('.be-link');
  const submit = part('[data-be-save]'), close = part('.be-close');
  const thumb = boardThumb(base);
  const model = base && boardChoice(base).localNames ? ' · Torino' : '';
  const side = data.spaces.length / 4;
  const picture = thumb ? `<img alt="" src="${thumb}">` : toolIcon('overview');
  const cells = data.spaces.map((s, i) => {
    const k = i % side, edge = Math.floor(i / side);
    const x = [side-k, 0, k, side][edge], y = [side, side-k, 0, k][edge];
    return `<button type="button" tabindex="-1" data-cell="${i}" style="grid-area:${y+1}/${x+1}"
      title="${i+1} · ${escapeHtml(s.name)}">${i+1}</button>`;
  }).join('');
  dialog.classList.add('board-studio');
  dialog.innerHTML = `<style>${css}</style>
    <header class="bs-head"><span>${editing ? ui.local : ui.fresh}</span></header>
    <div class="bs-work">
      <aside><div class="bs-preview" style="--n:${side+1}">
        <div class="bs-art">${picture}<strong></strong></div>${cells}
      </div></aside>
      <section>
        <div class="bs-tools">
          <div class="bs-switch">
            <button type="button" aria-controls="bs-spaces" aria-pressed="true">${toolIcon('grid')}${t('editor.spaces')}<b>${data.spaces.length}</b></button>
            <button type="button" aria-controls="bs-groups" aria-pressed="false">${toolIcon('house')}${t('editor.groups')}<b>${data.groups.length}</b></button>
          </div>
          <input type="search" placeholder="${ui.find}" aria-label="${ui.find}" autocomplete="off">
        </div>
        <div class="bs-content">
          <p class="bs-empty" hidden>${ui.empty} <button type="button">${ui.reset}</button></p>
        </div>
        <div class="bs-feedback"></div>
      </section>
    </div>
    <footer></footer>`;
  const header = part('.bs-head');
  header.prepend(title);
  const closeButton = close.querySelector('button')!;
  closeButton.innerHTML = toolIcon('close');
  closeButton.setAttribute('aria-label', t('btn.close'));
  header.append(close);
  const aside = part('aside');
  template.querySelector('span')!.textContent += model;
  aside.append(template, ...fields);
  if (!base) {
    const select = template.querySelector('select')!;
    select.add(new Option(ui.imported, '', true, true), 0);
  }
  if (editing) aside.insertAdjacentHTML('beforeend', `<button type="button" data-be-copy>${toolIcon('collection')}${ui.duplicate}</button>`);
  const area = part('.bs-content');
  form.replaceChildren(spaces,groups);
  form.onsubmit = e => e.preventDefault();
  spaces.id = 'bs-spaces';
  groups.id = 'bs-groups';
  groups.hidden = true;
  area.prepend(form);
  part('.bs-feedback').append(message,check,link);
  part('footer').append(actions, submit);
  const exportBtn = part('[data-be-export]');
  exportBtn.innerHTML = toolIcon('save') + t('editor.export');
  part('[data-be-share]').innerHTML = toolIcon('chain') + t('editor.link');
  const file = part<HTMLInputElement>('[data-be-import]');
  file.parentElement!.querySelector('svg')!.outerHTML = toolIcon('plus');
  file.parentElement!.tabIndex = 0;
  file.parentElement!.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); file.click();}
  };
  const del = dialog.querySelector<HTMLButtonElement>('[data-be-delete]');
  if (del) {
    del.setAttribute('aria-label', t('editor.delete'));
    del.title = t('editor.delete');
    del.innerHTML = toolIcon('bin');
  }
  const rows = [...spaces.children] as HTMLElement[];
  const tiles = [...dialog.querySelectorAll<HTMLButtonElement>('[data-cell]')];
  const preview = part('.bs-art strong');
  const tabs = [...dialog.querySelectorAll<HTMLButtonElement>('.bs-switch button')];
  const search = part<HTMLInputElement>('[type=search]');
  const empty = part('.bs-empty');
  const show = (districts: boolean) => {
    spaces.hidden = search.hidden = districts;
    groups.hidden = !districts;
    tabs.forEach((tab,i) => tab.setAttribute('aria-pressed',String(i===Number(districts))));
    area.scrollTop = 0;
    filter();
  };
  const filter = () => {
    const term = search.value.toLocaleLowerCase().trim();
    let hits = 0;
    rows.forEach((row,i) => {
      const match = !term || data.spaces[i].name.toLocaleLowerCase().includes(term) || String(i+1) === term.replace(/^#?0*/,'');
      row.hidden = !match;
      tiles[i].classList.toggle('dim',!match && !spaces.hidden);
      if (match) hits++;
    });
    empty.hidden = hits > 0 || spaces.hidden;
  };
  tabs.forEach((tab,i) => tab.onclick = () => show(i===1));
  search.oninput = () => { filter(); area.scrollTop = 0; };
  empty.querySelector('button')!.onclick = () => {search.value = ''; filter(); search.focus();};
  const paint = (i: number) => {
    const s = data.spaces[i];
    const color = s.type === 'property' ? data.groups.find(g=>g.id===s.group)?.color :
      s.type === 'card' ? (s.deck === 'sorte' ? '#e37836' : '#337da5') : s.type === 'start' ? '#c72b35' : '#967586';
    for (const el of [tiles[i],rows[i]]) el.style.setProperty('--swatch',color ?? '#956879');
  };
  let active = 0;
  function highlight(i: number) {
    tiles[active].classList.remove('here');
    active = i;
    const s = data.spaces[i];
    const amount = 'price' in s ? s.price : s.type==='tax' ? -s.amount : s.type==='start' ? s.salary : null;
    preview.textContent = s.name + (amount == null ? '' : ' · '+data.currency.symbol+' '+amount);
    tiles[i].classList.add('here');
    tiles[i].title = (i+1)+' · '+s.name;
  }
  rows.forEach((row,i) => {
    paint(i);
    row.insertAdjacentHTML('afterbegin',`<b>${String(i+1).padStart(2,'0')}</b>`);
    const space = data.spaces[i];
    if (space.type === 'start') {
      row.lastElementChild!.outerHTML = `<label class="be-num"><span>${ui.salary}</span><input type="number" min="0" max="1000" data-space-salary="${space.id}" value="${space.salary}"></label>`;
    }
    const value = row.querySelector<HTMLInputElement>('[type=number]');
    if (value) {
      value.step = '1';
      value.setAttribute('aria-label', t('editor.spaceN',{n:i+1})+' · '+value.previousElementSibling!.textContent);
    } else row.classList.add('bs-text');
    row.addEventListener('focusin', () => highlight(i));
    tiles[i].onclick = () => {
      search.value = '';
      show(false);
      row.scrollIntoView({block:'center'});
      const target = row.querySelector('input')!;
      target.focus({preventScroll:true});
      target.select();
    };
  });
  const note = document.createElement('small');
  note.textContent = ui.rent;
  aside.append(note);
  highlight(0);
  return (input: HTMLInputElement) => {
    if (input.dataset.groupColor) rows.forEach((_,i) => paint(i));
    if (input.closest('.be-space')) highlight(active);
  };
}
