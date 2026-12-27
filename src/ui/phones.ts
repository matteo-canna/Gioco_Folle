import { toolIcon } from './mapTools';
// Telefoni come telecomandi nella partita sullo stesso schermo.
// Nella schermata iniziale, in basso a destra, c'è un codice QR: chi lo inquadra apre il gioco sul
// suo telefono, sceglie nome e personaggio e prende un posto tra i giocatori. A partita iniziata il
// telefono gioca il suo turno (dadi, acquisti, aste, case, scambi), mentre questo schermo mostra il
// tabellone e gioca i posti delle persone senza telefono.
// Sotto c'è il tavolo online che esiste già (src/net/host.ts, WebRTC tra i browser, niente server):
// questo schermo fa da oste e i telefoni sono ospiti. Il modulo si scarica solo quando serve.
import { renderSVG } from 'uqr';
import type { Appearance, GameContext, PlayerSetup } from '../engine';
import { HostRoom } from '../net/host';
import type { Member } from '../net/protocol';
import type { Transport } from '../net/transport';
import { openTransport, tableCode, tableLink } from './online';
import { setupLooks } from './setup';
import { DESKTOP } from './platform';
import { mountJoinCard } from './joinCard';
import { CHARACTERS, characterImg, defaultAppearance } from './characters';
import { escapeHtml } from './view';
import { getLang, type Lang } from '../i18n';

// L'app per Mac non ha un indirizzo che il telefono possa aprire: il QR porta al sito pubblico.
export const PUBLIC_URL = 'https://matteo-canna.github.io/Gioco_Folle/';
// Oltre questo tempo senza rete la rotella lascia il posto a un avviso (il codice compare lo stesso appena la rete torna).
const SLOW_MS = 15_000;
const CHECK_MS = 300;
// se il pezzo di codice della rete non si scarica, si riprova da soli con questo intervallo
const REOPEN_MS = 3000;

// Testi della funzione nelle tre lingue (qui e non nei cataloghi, per non appesantire l'avvio).
const TEXTS: Record<Lang, Record<string, string>> = {
  it: {
    title: 'Giocate dal telefono',
    intro: 'Ognuno inquadra il codice col telefono, sceglie nome e personaggio e poi fa le sue mosse da lì.',
    show: 'Mostra il codice QR',
    hide: 'Nascondi',
    open: 'Telefoni',
    scan: 'Inquadra con la fotocamera del telefono',
    code: 'Codice stanza',
    typeIt: 'Senza QR: apri il gioco sul telefono e scrivi il codice.',
    connecting: 'Codice QR in preparazione…',
    none: 'Nessun telefono collegato.',
    full: 'nessun posto libero',
    ready: 'pronto',
    choosing: 'sta scegliendo',
    phone: 'telefono',
    screen: 'Schermo principale',
    error: 'Il codice QR non è pronto: controlla la connessione a internet. Appena torna, il codice compare da solo. Intanto potete giocare da questo schermo.',
    retry: 'Riprova',
    privacy: 'Telefoni e schermo si parlano direttamente (WebRTC), senza server del gioco: come nel gioco online, gli altri dispositivi vedono il tuo indirizzo IP.',
    sameWifi: 'Meglio se tutti sono sulla stessa rete Wi-Fi.',
    waitPhone: 'Gioca {name} dal telefono',
    footer: 'Telefoni collegati · codice {code}. Le partite con i telefoni non si salvano.',
    showQr: 'Mostra il QR',
    rejoin: 'Un telefono si è scollegato? Inquadra di nuovo il codice: riprende il suo posto. Intanto quel posto si gioca da questo schermo.',
    close: 'Chiudi',
  },
  en: {
    title: 'Play from your phone',
    intro: 'Everyone scans the code with their phone, picks a name and a character, then makes their moves from there.',
    show: 'Show the QR code',
    hide: 'Hide',
    open: 'Phones',
    scan: 'Scan it with your phone camera',
    code: 'Room code',
    typeIt: 'No QR? Open the game on your phone and type the code.',
    connecting: 'Preparing the QR code…',
    none: 'No phones connected.',
    full: 'no free seat',
    ready: 'ready',
    choosing: 'choosing',
    phone: 'phone',
    screen: 'Main screen',
    error: 'The QR code is not ready: check your internet connection. The code appears by itself as soon as it is back. Meanwhile you can play on this screen.',
    retry: 'Try again',
    privacy: 'Phones and screen talk directly (WebRTC), with no game server: as in online play, the other devices can see your IP address.',
    sameWifi: 'Best if everyone is on the same Wi-Fi network.',
    waitPhone: '{name} is playing from their phone',
    footer: 'Phones connected · code {code}. Games with phones are not saved.',
    showQr: 'Show the QR',
    rejoin: 'Did a phone disconnect? Scan the code again: it gets its seat back. Meanwhile that seat is played from this screen.',
    close: 'Close',
  },
  es: {
    title: 'Jugad desde el móvil',
    intro: 'Cada uno escanea el código con el móvil, elige nombre y personaje y luego hace sus jugadas desde allí.',
    show: 'Mostrar el código QR',
    hide: 'Ocultar',
    open: 'Móviles',
    scan: 'Escanéalo con la cámara del móvil',
    code: 'Código de la sala',
    typeIt: 'Sin QR: abre el juego en el móvil y escribe el código.',
    connecting: 'Preparando el código QR…',
    none: 'Ningún móvil conectado.',
    full: 'no hay sitio libre',
    ready: 'listo',
    choosing: 'eligiendo',
    phone: 'móvil',
    screen: 'Pantalla principal',
    error: 'El código QR no está listo: revisa la conexión a internet. En cuanto vuelva, el código aparece solo. Mientras tanto podéis jugar en esta pantalla.',
    retry: 'Reintentar',
    privacy: 'Los móviles y la pantalla se hablan directamente (WebRTC), sin servidor del juego: como en el juego online, los otros dispositivos ven tu dirección IP.',
    sameWifi: 'Mejor si todos están en la misma red wifi.',
    waitPhone: '{name} juega desde el móvil',
    footer: 'Móviles conectados · código {code}. Las partidas con móviles no se guardan.',
    showQr: 'Mostrar el QR',
    rejoin: '¿Se ha desconectado un móvil? Escanea otra vez el código: recupera su sitio. Mientras tanto ese sitio se juega desde esta pantalla.',
    close: 'Cerrar',
  },
};
function tx(key: string): string {
  return TEXTS[getLang()]?.[key] ?? TEXTS.it[key];
}

// Testi per la partita in corso (main.ts): chi gioca dal telefono e il riquadro in fondo al pannello.
export function waitText(nameHtml: string): string {
  return tx('waitPhone').replace('{name}', nameHtml);
}
export function footerHtml(code: string): string {
  return `<p class="saved">${toolIcon('phone')} ${tx('footer').replace('{code}', `<strong>${escapeHtml(code)}</strong>`)}
    <button type="button" class="link" data-action="phonesQr">${tx('showQr')}</button></p>`;
}

// Il codice da scrivere sul telefono, grande abbastanza da leggerlo da lontano. A voce si legge lettera per lettera.
function codeHtml(code: string): string {
  return `<p class="phone-qr-room">${tx('code')} <strong data-phone-code>${escapeHtml(code)}</strong> <small>${tx('typeIt')}</small></p>`;
}

// Durante la partita: il QR di nuovo, per chi deve ricollegare il telefono.
export function showGameQr(code: string): void {
  injectStyle();
  document.querySelector('.phone-qr')?.remove();
  if (!code) return;
  const box = document.createElement('aside');
  box.className = 'phone-qr open in-game';
  box.setAttribute('aria-labelledby', 'phone-qr-title');
  box.innerHTML = `<header><h2 id="phone-qr-title"><span aria-hidden="true">${toolIcon('phone')}</span> ${tx('title')}</h2>
      <button type="button" class="phone-qr-hide" data-phone-close>${tx('close')}</button></header>
    <a class="phone-qr-code" href="${escapeHtml(phoneLink(code))}" target="_blank" rel="noopener" aria-label="${escapeHtml(tx('scan'))}">${qrSvg(phoneLink(code))}</a>
    <p class="phone-qr-scan">${tx('scan')}</p>
    ${codeHtml(code)}
    <p class="hint">${tx('rejoin')}</p>`;
  box.querySelector('[data-phone-close]')!.addEventListener('click', () => box.remove());
  document.body.append(box);
  box.querySelector<HTMLElement>('[data-phone-close]')!.focus();
}

// Indirizzo da mettere nel QR.
export function phoneLink(code: string, desktop = DESKTOP): string {
  return desktop ? `${PUBLIC_URL}#tavolo=${code}` : tableLink(code);
}

// QR come SVG (scuro su chiaro, con il margine bianco che serve alle fotocamere).
export function qrSvg(text: string): string {
  return renderSVG(text, { border: 2, pixelSize: 8, ecc: 'M' });
}

interface Link {
  code: string;
  room: HostRoom | null;
  transport: Transport | null;
  // wait: rotella · ready: il codice si può inquadrare · slow: la rete non risponde (si continua a provare)
  status: 'wait' | 'ready' | 'slow';
  opening: boolean;
  tried: number;
  since: number;
  // posto nella schermata iniziale (indice della riga) di ogni telefono
  rows: Map<string, number>;
}

let link: Link | null = null;
let ctxRef: GameContext | null = null;
// La scheda è aperta a ogni arrivo sulla schermata iniziale; "Nascondi" vale finché ci si resta.
let open = true;
let pending: Map<string, number> | null = null;
let listening = false;

// Si è usciti dalla schermata iniziale (partita in corso): al prossimo arrivo la scheda si riapre.
export function leftSetup(): void {
  open = true;
}

// Mostra il riquadro del QR sopra la schermata iniziale (e rimette i telefoni nelle loro righe).
// enter: si entra in un tavolo aperto da altri, con il codice o con il lettore di QR.
export function mountPhones(app: HTMLElement, ctx: GameContext, enter: (code: string) => void): void {
  ctxRef = ctx;
  mountJoinCard(enter);
  injectStyle();
  if (!listening) {
    listening = true;
    const again = () => { const box = document.querySelector<HTMLElement>('.phone-qr:not(.in-game)'), f = form(); if (box && f) place(box, f); };
    narrow?.addEventListener('change', again);
    // "Nuova partita" mostra il modulo: la scheda ci entra
    app.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-new-game]')) setTimeout(again); });
    // prima che la schermata iniziale legga il modulo: quale riga diventerà quale posto
    app.addEventListener('submit', (e) => onSubmit(e.target as HTMLFormElement), true);
    // il giocatore uno toglie il posto di un telefono, o ne cambia il personaggio (setup.ts)
    app.addEventListener('seat-kick', (e) => {
      const peer = (e as CustomEvent<string>).detail;
      link?.room?.kick(peer);
    });
    app.addEventListener('seat-look', (e) => {
      const i = (e as CustomEvent<number>).detail;
      const peer = [...(link?.rows ?? [])].find(([, row]) => row === i)?.[0];
      if (peer) link?.room?.editMember(peer, { look: setupLooks[i] });
    });
  }
  if (open && form()) ensureLink();
  if (link?.room) syncRows(link.room.members);
  draw(app);
}

function ensureLink(): void {
  if (link || !ctxRef) return;
  const l: Link = { code: tableCode(), room: null, transport: null, status: 'wait', opening: false, tried: 0, since: Date.now(), rows: new Map() };
  link = l;
  openRoom(l);
  // il codice si mostra quando il tavolo è davvero raggiungibile, anche se la rete arriva dopo
  const timer = setInterval(() => {
    if (link !== l || l.status === 'ready') return clearInterval(timer);
    if (!l.room && Date.now() - l.tried > REOPEN_MS) openRoom(l);
    if (check(l)) draw();
  }, CHECK_MS);
}

function openRoom(l: Link): void {
  if (l.opening || !ctxRef) return;
  l.opening = true;
  const ctx = ctxRef;
  void openTransport(l.code).then(
    (transport) => {
      l.opening = false;
      if (link !== l) return transport.leave();
      const room = new HostRoom(transport, ctx, tx('screen'), null);
      room.onLobby = (members) => {
        if (link !== l) return;
        syncRows(members);
        draw();
      };
      l.room = room;
      l.transport = transport;
      if (check(l)) draw();
    },
    () => {
      // il pezzo di codice della rete non è arrivato: si riprova tra poco, o subito con "Riprova"
      l.opening = false;
      l.tried = Date.now();
      if (l.status === 'slow') return;
      l.status = 'slow';
      if (link === l) draw();
    },
  );
}

// Aggiorna lo stato del tavolo; true se è cambiato.
function check(l: Link): boolean {
  const before = l.status;
  if (l.transport && (l.transport.connected?.() ?? true)) l.status = 'ready';
  else if (Date.now() - l.since > SLOW_MS) l.status = 'slow';
  return l.status !== before;
}

function form(): HTMLFormElement | null {
  return document.querySelector<HTMLFormElement>('#setup-form');
}

function phones(): Member[] {
  return link?.room?.members.filter((m) => !m.host) ?? [];
}

// Ogni telefono prende una riga libera della schermata iniziale: nome e personaggio vengono dal
// telefono, il colore resta quello della riga (così non si ripete).
function syncRows(members: Member[]): void {
  const f = form();
  if (!f || !link) return;
  const here = new Set(members.filter((m) => !m.host).map((m) => m.id));
  for (const [peer, i] of link.rows) {
    if (here.has(peer)) continue;
    link.rows.delete(peer);
    releaseRow(f, i);
  }
  for (const m of members) {
    if (m.host) continue;
    let i = link.rows.get(m.id) ?? null;
    if (i === null) {
      // c'è una partita salvata da riprendere: chi si siede col telefono ne vuole una nuova
      if (f.hidden) document.querySelector<HTMLButtonElement>('.resume [data-new-game]')?.click();
      i = freeRow(f);
      if (i === null) continue;
      link.rows.set(m.id, i);
    }
    fillRow(f, i, m);
  }
}

function rowOf(f: HTMLFormElement, i: number): HTMLElement | null {
  return f.querySelector<HTMLInputElement>(`input[name=p${i}]`)?.closest<HTMLElement>('.setup-row') ?? null;
}

function freeRow(f: HTMLFormElement): number | null {
  const taken = new Set(link?.rows.values());
  const rows = [...f.querySelectorAll<HTMLElement>('.setup-row')];
  const visible = rows.findIndex((r, i) => !r.hidden && !taken.has(i) && !r.querySelector<HTMLInputElement>('input[name^=p]')!.value.trim());
  if (visible >= 0) return visible;
  // nessuna riga vuota: se ne apre un'altra come fa "Aggiungi giocatore"
  const add = f.querySelector<HTMLButtonElement>('[data-add-seat]');
  const next = rows.findIndex((r) => r.hidden);
  if (!add || add.hidden || add.disabled || next < 0) return null;
  add.click();
  return rows[next].hidden ? null : next;
}

function fillRow(f: HTMLFormElement, i: number, m: Member): void {
  const row = rowOf(f, i);
  if (!row) return;
  // righe nascoste (ridisegno della schermata): si riaprono in ordine
  for (let n = 0; row.hidden && n < 12; n++) f.querySelector<HTMLButtonElement>('[data-add-seat]')?.click();
  const input = row.querySelector<HTMLInputElement>(`input[name=p${i}]`)!;
  const select = row.querySelector<HTMLSelectElement>(`select[name=t${i}]`);
  const look: Appearance | null = m.look;
  if (look) {
    setupLooks[i] = { ...look, color: setupLooks[i].color };
    // chi gioca allo schermo e non ha ancora scelto lascia la pedina a chi l'ha scelta dal telefono
    const phoneRows = new Set(link?.rows.values());
    setupLooks.forEach((l, j) => {
      if (j === i || phoneRows.has(j) || l.character !== look.character || l.character !== defaultAppearance(j).character) return;
      const free = CHARACTERS.find((c) => !setupLooks.some((x) => x.character === c.id));
      if (!free) return;
      setupLooks[j] = { ...l, character: free.id, item: '' };
      rowOf(f, j)?.querySelector('input')?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  row.dataset.phone = m.id;
  // il nome lo può cambiare anche chi sta allo schermo: il telefono riceve quello nuovo
  if (document.activeElement !== input) input.value = m.name.slice(0, 16);
  if (!input.dataset.phoneEdit) {
    input.dataset.phoneEdit = '1';
    input.addEventListener('change', () => {
      const peer = row.dataset.phone;
      if (peer && input.value.trim()) link?.room?.editMember(peer, { name: input.value.trim() });
    });
  }
  if (select) {
    select.value = 'human';
    select.disabled = true;
  }
  if (!row.querySelector('.phone-badge')) {
    row.querySelector('.seat-meta')?.insertAdjacentHTML('beforeend', `<span class="phone-badge">${toolIcon('phone')} ${tx('phone')}</span>`);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function releaseRow(f: HTMLFormElement, i: number): void {
  const row = rowOf(f, i);
  if (!row) return;
  const input = row.querySelector<HTMLInputElement>(`input[name=p${i}]`)!;
  delete row.dataset.phone;
  input.value = '';
  const select = row.querySelector<HTMLSelectElement>(`select[name=t${i}]`);
  if (select) select.disabled = false;
  row.querySelector('.phone-badge')?.remove();
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

// Dalle righe al posto in partita: la schermata iniziale tiene solo le righe con un nome, in ordine.
export function seatsFromRows(rowNames: string[], rows: Map<string, number>, max: number): Map<string, number> {
  const seatOfRow = new Map<number, number>();
  let n = 0;
  rowNames.forEach((name, i) => {
    if (i < max && name.trim()) seatOfRow.set(i, n++);
  });
  const out = new Map<string, number>();
  for (const [peer, i] of rows) {
    const seat = seatOfRow.get(i);
    if (seat !== undefined) out.set(peer, seat);
  }
  return out;
}

function onSubmit(f: HTMLFormElement): void {
  pending = null;
  if (f.id !== 'setup-form' || !link?.rows.size) return;
  const names = [...f.querySelectorAll<HTMLInputElement>('.setup-row input[name^=p]')].map((x) => x.value);
  const demo = f.querySelector<HTMLInputElement>('input[name=demo]')?.checked;
  pending = seatsFromRows(names, link.rows, demo ? 12 : 8);
}

// Chiamata quando la partita parte: se ci sono telefoni seduti, restituisce il tavolo da usare e il
// posto di ogni telefono (da qui in poi il tavolo lo tiene main.ts). Altrimenti null.
export function takeSeats(players: PlayerSetup[]): { room: HostRoom; code: string; seats: Map<string, number> } | null {
  const seats = pending;
  pending = null;
  const room = link?.room;
  if (!link || !room || !seats?.size) return null;
  // controllo: il posto ha proprio il nome del telefono (la partita del giorno o un torneo non usano le righe)
  for (const [peer, seat] of seats) {
    const m = room.members.find((x) => x.id === peer);
    if (!m || players[seat]?.name !== m.name.slice(0, 16)) return null;
  }
  const out = { room, code: link.code, seats };
  link = null;
  document.querySelector('.phone-qr')?.remove();
  return out;
}

// Il tavolo è stato chiuso (uscita dalla partita): alla prossima schermata iniziale se ne apre uno nuovo.
export function forget(): void {
  open = true;
  link = null;
  pending = null;
}

// Sul telefono la scheda sta subito dopo "Chi gioca?", dove serve; altrove è un riquadro fisso di lato.
let home: HTMLElement | null = null;
const narrow = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 900px)');
function place(box: HTMLElement, f: HTMLElement): void {
  const step = narrow?.matches && !f.hidden ? f.querySelector('.setup-steps > .step') : null;
  if (step) {
    if (step.nextElementSibling !== box) step.after(box);
  } else if (home && box.parentElement !== home) home.append(box);
}

function draw(app: HTMLElement | null = null): void {
  const f = form();
  let box = document.querySelector<HTMLElement>('.phone-qr');
  if (!f) {
    box?.remove();
    return;
  }
  if (!box) {
    box = document.createElement('aside');
    box.className = 'phone-qr';
    box.setAttribute('aria-labelledby', 'phone-qr-title');
    box.addEventListener('click', onClick);
    home = app ?? f.closest('main') ?? document.body;
  }
  place(box, f);
  box.classList.toggle('open', open);
  if (!open) {
    box.innerHTML = `<h2 id="phone-qr-title" class="visually-hidden">${tx('title')}</h2>
      <button type="button" class="phone-qr-toggle" data-phone-show aria-expanded="false">
        <span aria-hidden="true">${toolIcon('phone')}</span> <span>${tx('title')}</span>
      </button>`;
    return;
  }
  const list = phones();
  const rows = link?.rows ?? new Map();
  const body = link?.status === 'slow'
    ? `<p class="error" role="status">${tx('error')}</p><button type="button" class="phone-qr-hide phone-qr-retry" data-phone-retry>${tx('retry')}</button>`
    : link?.status !== 'ready'
      ? `<p class="phone-qr-wait" role="status"><i aria-hidden="true"></i>${tx('connecting')}</p>`
      : `<a class="phone-qr-code" href="${escapeHtml(phoneLink(link.code))}" target="_blank" rel="noopener" aria-label="${escapeHtml(tx('scan'))}: ${escapeHtml(phoneLink(link.code))}">${qrSvg(phoneLink(link.code))}</a>
        <p class="phone-qr-scan">${tx('scan')}</p>
        ${codeHtml(link.code)}`;
  box.innerHTML = `
    <header><h2 id="phone-qr-title"><span aria-hidden="true">${toolIcon('phone')}</span> ${tx('title')}</h2>
      <button type="button" class="phone-qr-hide" data-phone-hide aria-expanded="true">${tx('hide')}</button></header>
    <p class="hint">${tx('intro')}</p>
    ${body}
    <ul class="phone-qr-list" aria-live="polite">${list.length
      ? list.map((m) => `<li>${m.look ? characterImg(m.look.character, 'chip-img') : toolIcon('phone')} <strong>${escapeHtml(m.name)}</strong> <small>${rows.has(m.id) ? (m.ready ? tx('ready') : tx('choosing')) : tx('full')}</small></li>`).join('')
      : `<li class="hint">${tx('none')}</li>`}</ul>
    <details class="phone-qr-privacy"><summary>Privacy</summary><p>${tx('privacy')} ${tx('sameWifi')}</p></details>`;
}

function onClick(e: Event): void {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (!b) return;
  if (b.hasAttribute('data-phone-show')) {
    open = true;
    ensureLink();
    draw();
    document.querySelector<HTMLElement>('.phone-qr [data-phone-hide]')?.focus();
  } else if (b.hasAttribute('data-phone-retry')) {
    if (!link) return;
    link.status = 'wait';
    link.since = Date.now();
    if (link.transport) link.transport.wake?.();
    else openRoom(link);
    draw();
    document.querySelector<HTMLElement>('.phone-qr [data-phone-hide]')?.focus();
  } else if (b.hasAttribute('data-phone-hide')) {
    // il tavolo resta aperto: i telefoni già collegati non perdono il posto
    open = false;
    draw();
    document.querySelector<HTMLElement>('.phone-qr [data-phone-show]')?.focus();
  }
}

function injectStyle(): void {
  if (document.getElementById('phone-qr-style')) return;
  const st = document.createElement('style');
  st.id = 'phone-qr-style';
  st.textContent = `
.phone-qr { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); z-index: 60;
  color: #fff6e9; font-size: 0.92rem; }
.phone-qr.open { width: min(300px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); overflow: auto; padding: 14px 16px 12px;
  background: #381429; border: 2px solid #fff4e8; border-radius: 20px; box-shadow: 0 5px #50132c, 0 14px 40px rgba(0,0,0,.35); }
.phone-qr header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.phone-qr h2 { margin: 0; font: 400 1.12rem/1.2 Titan, var(--font, sans-serif); color: #fff6e9; display: flex; align-items: center; gap: 8px; }
.phone-qr h2 > span { display: inline-grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 10px;
  background: #8affda; color: #381429; }
.phone-qr .hint { color: #f3dfe4; margin: 6px 0; line-height: 1.35; }
.phone-qr .error { color: #ffd2c8; }
.phone-qr-hide { min-height: 36px; padding: 4px 12px; font-size: .85rem; font-weight: 700; border-radius: 10px;
  background: #fff6e9; color: #381429; border: 2px solid #381429; box-shadow: 0 3px #a35157; }
.phone-qr-hide:hover { background: #ffd6c4; }
.phone-qr-toggle { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 8px 16px; border-radius: 999px;
  font-weight: 700; background: #fff6e9; color: #381429; border: 2px solid #381429; box-shadow: 0 4px #50132c; }
.phone-qr-code { display: block; width: 184px; margin: 8px auto 4px; padding: 6px; background: #fff; border-radius: 14px; line-height: 0;
  border: 2px solid #fff4e8; box-shadow: 0 3px #50132c; }
.phone-qr-code svg { width: 100%; height: auto; }
.phone-qr-wait { display: grid; place-content: center; justify-items: center; gap: 14px; min-height: 236px; margin: 0; padding: 0 8px;
  text-align: center; font-weight: 700; }
.phone-qr-wait i { width: 44px; height: 44px; border-radius: 50%; border: 5px solid #dfb7b2; border-top-color: #bf2017;
  animation: phone-qr-spin 1s linear infinite; }
@keyframes phone-qr-spin { to { rotate: 1turn; } }
@media (prefers-reduced-motion: reduce) { .phone-qr-wait i { animation-duration: 4s; } }
.phone-qr :is(.phone-qr-scan, .phone-qr-room) { text-align: center; margin: 4px 0 8px; color: #f3dfe4; }
.phone-qr-room { display: grid; justify-items: center; gap: 4px; font-weight: 700; }
.phone-qr-room strong { padding: 5px 8px 5px 14px; border-radius: 12px; font: 700 1.6rem/1.1 ui-monospace, monospace;
  letter-spacing: .16em; background: #8affda; color: #381429; }
.phone-qr-room small { font-size: .84rem; font-weight: 400; line-height: 1.35; }
.phone-qr-list { list-style: none; margin: 6px 0; padding: 8px 0 0; border-top: 1px solid rgba(255,244,232,.25); display: grid; gap: 6px; }
.phone-qr-list li { display: flex; align-items: center; gap: 8px; }
.phone-qr-list .chip-img { width: 28px; height: 28px; }
.phone-qr-list small { margin-left: auto; color: #f3dfe4; }
.phone-qr-privacy { font-size: .8rem; color: #f3dfe4; }
.phone-qr-privacy summary { cursor: pointer; min-height: 32px; display: flex; align-items: center; }
.phone-badge { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; padding: 2px 8px; border-radius: 999px;
  font-size: .78rem; font-weight: 700; background: #8affda; color: #381429; white-space: nowrap; }
.setup-row[data-phone] input { font-weight: 700; }
/* nella schermata iniziale il riquadro prende lo stile delle schede intorno: carta chiara, bordo
   prugna, ombra piena sotto e titoli in Titan (come "La tua partita") */
body:has(main.setup) .phone-qr:not(.in-game) { color: #351427; }
body:has(main.setup) .phone-qr.open:not(.in-game) { background: #fffaf4; border: 2px solid #461127; border-radius: 20px;
  box-shadow: 0 4px #65172c; padding: 16px 16px 12px; }
body:has(main.setup) .phone-qr:not(.in-game) h2 { font-size: 1.18rem; color: #401327; }
body:has(main.setup) .phone-qr:not(.in-game) h2 > span { width: 32px; height: 32px; background: #bf2017; color: #fff; }
body:has(main.setup) .phone-qr:not(.in-game) .hint, body:has(main.setup) .phone-qr:not(.in-game) :is(.phone-qr-scan, .phone-qr-room),
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-list small, body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-privacy { color: #694254; }
body:has(main.setup) .phone-qr:not(.in-game) .error { color: #ac1626; font-weight: 700; }
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-hide { background: #fff4ec; color: #401327; border-color: #461127;
  border-radius: 12px; box-shadow: 0 3px #65172c; font-weight: 800; }
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-hide:hover { background: #ffe3dd; }
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-code { border: 2px solid #461127; border-radius: 14px; box-shadow: 0 3px #65172c; }
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-room strong { background: #ffddd3; color: #401327; border: 2px solid #461127; }
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-list { border-top-color: #dfb7b2; }
body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-list li:not(.hint) { padding: 4px 8px; border-radius: 12px; background: #fff0eb; }
body:has(main.setup) .phone-qr-toggle { background: #fffaf4; color: #401327; border: 2px solid #461127; border-radius: 14px;
  box-shadow: 0 4px #65172c; font-weight: 800; }
body:has(main.setup) .phone-qr-toggle:hover { background: #ffe3dd; }
body:has(main.setup) .phone-qr-toggle > span:first-child { color: #bf2017; }
body:has(main.setup) .phone-badge { background: #82f6d0; color: #32152a; border: 2px solid #401327; }
@media (min-width: 901px) {
  .phone-qr.open:not(.in-game) { width: 236px; }
  .phone-qr.open:not(.in-game) .phone-qr-code { width: 150px; }
  body:has(main.setup) .phone-qr.open:not(.in-game) { padding: 14px 12px 10px; }
  body:has(main.setup) .phone-qr:not(.in-game) h2 { font-size: .92rem; gap: 6px; }
  body:has(main.setup) .phone-qr:not(.in-game) h2 > span { width: 24px; height: 24px; }
  body:has(main.setup) .phone-qr:not(.in-game) .phone-qr-hide { min-height: 32px; padding: 2px 8px; font-size: .78rem; margin-bottom: 3px; }
  body:has(.phone-qr.open:not(.in-game)) .setup { max-width: min(1120px, calc(100vw - 268px));
    margin-left: max(0px, calc((100vw - 252px - min(1120px, 100vw - 268px)) / 2)); margin-right: 252px; }
  .phone-qr.in-game { z-index: 300; }
}
/* finestra stretta con la scheda di lato: un giocatore per riga e niente scorciatoie interne, che si
   spezzerebbero lettera per lettera */
@media (min-width: 901px) and (max-width: 1240px) {
  body:has(.phone-qr.open:not(.in-game)) .setup nav.step-links { display: none; }
  body:has(.phone-qr.open:not(.in-game)) main.setup .seat-list { grid-template-columns: minmax(0, 1fr); }
  body:has(.phone-qr.open:not(.in-game)) main.setup .setup-form { grid-template-columns: minmax(0, 1fr) clamp(224px, 26vw, 300px); }
  body:has(.phone-qr.open:not(.in-game)) main.setup .summary-lines > div { flex-wrap: wrap; }
  body:has(.phone-qr.open:not(.in-game)) main.setup .summary-lines :is(dt, dd) { overflow-wrap: normal; }
  body:has(.phone-qr.open:not(.in-game)) main.setup .cover-nav { grid-template-columns: repeat(5, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .phone-qr.in-game { z-index: 300; bottom: max(16px, env(safe-area-inset-bottom)); }
  .phone-qr { bottom: calc(96px + env(safe-area-inset-bottom)); }
  .phone-qr-code { width: 160px; }
  /* telefono e finestre strette: il riquadro aperto sta sotto la configurazione come le altre schede,
     invece di coprirla */
  body:has(main.setup) .phone-qr.open:not(.in-game) { position: static; width: auto; max-width: 520px; max-height: none;
    margin: 12px 16px 110px; }
  body:has(main.setup) .setup-steps > .phone-qr.open:not(.in-game) { margin: 0; max-width: none; text-align: start; }
  .setup-steps > .phone-qr [data-phone-hide] { flex: none; white-space: nowrap; }
  body:has(main.setup) .phone-qr.open:not(.in-game) .phone-qr-code { width: 184px; }
}
@media (min-width: 553px) and (max-width: 900px) {
  body:has(main.setup) .phone-qr.open:not(.in-game) { margin-inline: auto; }
  body:has(main.setup) .setup-steps > .phone-qr.open:not(.in-game) { margin: 0; }
}`;
  document.head.append(st);
}
