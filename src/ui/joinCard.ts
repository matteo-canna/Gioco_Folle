// "Entra in una partita": il codice della stanza e, su telefoni e tablet, il pulsante che inquadra il QR.
// Un solo modulo per tutti: sui dispositivi a tocco sta in cima alla schermata iniziale, sul computer
// dentro la scheda del gioco online. Arriva insieme a phones.ts, con testi e stile propri.
import { getLang, type Lang } from '../i18n';
import { cleanCode, codeFromHash } from './onlineCode';
import { escapeHtml as E } from './view';

const it = {
  title: 'Entra in una partita',
  scan: 'Inquadra il codice QR',
  code: 'Codice stanza',
  hint: 'È scritto sullo schermo di chi ha aperto la partita.',
  join: 'Entra',
  bad: 'Il codice ha 6 caratteri, senza le lettere I, L, O e i numeri 0 e 1. Controllalo e riprova.',
  noScanner: 'Il lettore QR non si è scaricato. Controlla la connessione, oppure scrivi il codice stanza.',
};
const TEXTS: Record<Lang, typeof it> = {
  it,
  en: {
    title: 'Join a game',
    scan: 'Scan the QR code',
    code: 'Room code',
    hint: 'It is shown on the screen of whoever opened the game.',
    join: 'Join',
    bad: 'The code has 6 characters, without the letters I, L, O or the numbers 0 and 1. Check it and try again.',
    noScanner: 'The QR reader did not download. Check your connection, or type the room code.',
  },
  es: {
    title: 'Entra en una partida',
    scan: 'Escanea el código QR',
    code: 'Código de la sala',
    hint: 'Está en la pantalla de quien abrió la partida.',
    join: 'Entrar',
    bad: 'El código tiene 6 caracteres, sin las letras I, L, O ni los números 0 y 1. Compruébalo y vuelve a intentarlo.',
    noScanner: 'El lector de QR no se ha descargado. Comprueba la conexión o escribe el código de la sala.',
  },
};

// Codice da quello che c'è scritto in un QR. Il contenuto non è fidato: vale solo un link con
// "#tavolo=" e un codice ben fatto. L'indirizzo non si apre mai, si usa soltanto il codice.
export function codeFromQr(text: string): string | null {
  const i = text.indexOf('#tavolo=');
  return i < 0 ? null : codeFromHash(text.slice(i));
}

// Codice scritto a mano, oppure il link intero incollato nella casella.
export function codeFromText(text: string): string | null {
  return codeFromQr(text) ?? cleanCode(text);
}

const touch = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 900px), (pointer: coarse)');
let listening = false;

function place(card: HTMLElement): void {
  const nav = document.querySelector('.setup .cover-nav');
  const slot = document.querySelector('[data-join-slot]');
  if (touch?.matches && nav) nav.after(card);
  else slot?.append(card);
  card.classList.toggle('card', !!touch?.matches);
}

export function mountJoinCard(enter: (code: string) => void): void {
  if (!document.querySelector('[data-join-slot]') || document.querySelector('.join-card')) return;
  injectStyle();
  const s = TEXTS[getLang()];
  const card = document.createElement('section');
  card.className = 'join-card';
  card.setAttribute('aria-labelledby', 'join-card-title');
  card.innerHTML = `<h2 id="join-card-title">${E(s.title)}</h2>
    <button type="button" class="join-scan" data-join-scan>
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 8h3v3H8zM14 8h2M14 11h2v2M8 14v2h2M13 16h3"/></svg>
      ${E(s.scan)}</button>
    <form class="join-form" data-online-join novalidate>
      <label for="online-code">${E(s.code)}</label>
      <div>
        <input id="online-code" name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="ABC234" aria-describedby="join-hint join-error">
        <button type="submit">${E(s.join)}</button>
      </div>
      <p class="join-hint" id="join-hint">${E(s.hint)}</p>
      <p class="error" role="alert" id="join-error" data-online-error hidden></p>
    </form>`;
  const input = card.querySelector('input')!;
  const error = card.querySelector<HTMLElement>('[data-online-error]')!;
  const say = (text: string) => {
    error.textContent = text;
    error.hidden = !text;
  };
  input.addEventListener('input', () => {
    say('');
    input.removeAttribute('aria-invalid');
  });
  card.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = codeFromText(input.value);
    if (code) return enter(code);
    say(s.bad);
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  });
  card.querySelector('[data-join-scan]')!.addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    b.disabled = true;
    say('');
    // il lettore pesa: si scarica solo adesso
    import('./qrScanner')
      .then((m) => m.openScanner({ read: codeFromQr, enter, type: () => input.focus() }))
      .catch(() => say(s.noScanner))
      .finally(() => (b.disabled = false));
  });
  if (!listening) {
    listening = true;
    touch?.addEventListener('change', () => {
      const c = document.querySelector<HTMLElement>('.join-card');
      if (c) place(c);
    });
  }
  place(card);
}

function injectStyle(): void {
  if (document.getElementById('join-card-style')) return;
  const st = document.createElement('style');
  st.id = 'join-card-style';
  st.textContent = `
.join-card { text-align: left; }
.setup .join-card.card { padding: 14px 16px; margin: 0 0 14px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.setup .join-card h2 { margin: 0; font: 400 1.28rem/1.2 Titan, var(--font); color: #401327; }
.setup .join-card:not(.card) :is(h2, .join-scan) { display: none; }
.setup .join-card .join-scan { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 56px; padding: 8px 14px;
  background: #401327; color: #fff6e9; border: 2px solid #2a0b19; border-radius: 14px; box-shadow: 0 4px #a35157; font: 400 1.12rem/1.2 Titan, var(--font); }
.setup .join-card .join-scan:hover { background: #5a1d38; }
.setup .join-card .join-scan:active { transform: translateY(2px); box-shadow: 0 2px #a35157; }
.join-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 5px; }
.join-form label { font-weight: 800; }
.join-form > div { display: flex; gap: 8px; }
.setup .join-form input { flex: 1; width: 0; min-width: 0; min-height: 48px; padding: 6px 12px; border: 2px solid #461127; border-radius: 12px; background: #fff; color: #351427;
  font: 700 1.2rem/1.2 ui-monospace, monospace; letter-spacing: .14em; text-transform: uppercase; }
.setup .join-form input::placeholder { color: #8a6b78; opacity: 1; }
.setup .join-form input[aria-invalid] { border-color: #ac1626; }
.setup .join-form button { min-height: 48px; padding: 6px 20px; border: 2px solid #461127; border-radius: 12px; background: #fff4ec; color: #401327; box-shadow: 0 3px #65172c; font-weight: 800; }
.setup .join-form button:hover { background: #ffe3dd; }
.setup .join-form :is(.join-hint, .error) { margin: 0; font-size: .92rem; line-height: 1.35; }
.setup .join-form .join-hint { color: #694254; }
.setup .join-form .error { color: #ac1626; font-weight: 700; }`;
  document.head.append(st);
}
