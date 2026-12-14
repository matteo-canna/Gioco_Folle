import { postcard } from './cardArt';
import { board } from '../data';
import { seal, toolIcon } from './mapTools';
// Soldi che si muovono, avvisi brevi e momenti forti dopo una mossa.
// Le funzioni che guardano lo stato sono pure (si provano in tests/momenti.test.ts);
// quelle in fondo mettono gli avvisi nella pagina.
import type { GameState, LogLine } from '../engine';
import { t, text, type Message, type MsgKey } from '../i18n';
import { motionReduced } from './motion';

// Parte pura (anche per le battute della mossa, src/engine/beats.ts).
export { moneyChanges, bigMoments, type MoneyChange, type Moment } from '../engine/moments';
import type { MoneyChange, Moment } from '../engine/moments';

// Righe del registro che spiegano un movimento di soldi (o una carta pescata, che lo dice da sé).
const MONEY_KEYS = new Set<MsgKey>([
  'log.rent',
  'log.tax',
  'log.pot',
  'log.passGo',
  'log.jailFine',
  'log.interest',
  'log.interestReceived',
  'log.buys',
  'log.auctionWon',
  'log.draws',
]);

function freshLines(prev: GameState, next: GameState): LogLine[] {
  const n = Math.min(Math.max((next.eventCount ?? 0) - (prev.eventCount ?? 0), 0), next.log.length);
  return n ? next.log.slice(-n) : [];
}

// Le frasi degli avvisi brevi: chi paga o incassa quanto, e perché.
export function moneyNotices(prev: GameState, next: GameState): Message[] {
  return freshLines(prev, next).filter((l): l is Message => typeof l === 'object' && !!l && MONEY_KEYS.has(l.k));
}

// ——— nella pagina ———

function layer(id: string, cls: string): HTMLElement {
  let el = document.getElementById(id);
  if (el) return el;
  el = document.createElement('div');
  el.id = id;
  el.className = cls;
  // il lettore di schermo le stesse frasi le sente già dagli annunci
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  return el;
}

const NOTICE_MS = 3200;
// avvisi visibili insieme: gli altri aspettano in fila
const MAX_VISIBLE = 2;
// la fila non cresce all'infinito: con le mosse velocissime del computer si tengono gli ultimi
const MAX_QUEUE = 6;
// pausa tra un avviso e il successivo, così non arrivano tutti nello stesso istante
const STAGGER_MS = 420;

// Quanto conta un avviso: le carte e il cronista si vedono grandi, i soldi piccoli.
export function noticeWeight(m: Message): 'big' | 'normal' | 'small' {
  const k = String(m.k);
  if (k === 'log.draws' || k.startsWith('cron.')) return 'big';
  if (MONEY_KEYS.has(m.k)) return 'small';
  return 'normal';
}

const queue: { m: Message; factor: number }[] = [];
let pumping: ReturnType<typeof setTimeout> | null = null;

function noticeElement(m: Message): HTMLElement {
  const el = document.createElement('div');
  el.className = `notice ${noticeWeight(m)}`;
  if (m.k === 'log.draws') {
    el.classList.add('drawn-card');
    el.innerHTML = postcard('card');
    // le carte proprie della mappa hanno un'etichetta, così si riconoscono
    if (board.cards?.some((c) => c.id === m.p?.card)) {
      el.classList.add('map-card');
      const tag = document.createElement('span');
      tag.className = 'map-card-tag';
      tag.textContent = `★ ${t('card.mapTag')}`;
      el.append(tag);
    }
    el.append(document.createTextNode(text(m)));
  } else if (m.k === 'log.auctionWon' || m.k === 'log.buys') {
    el.innerHTML = seal(m.k === 'log.auctionWon' ? 'auction' : 'house');
    el.append(document.createTextNode(' ' + text(m)));
  } else el.textContent = text(m);
  // le frasi del cronista hanno un aspetto loro
  if (String(m.k).startsWith('cron.')) el.classList.add('cronista');
  return el;
}

function pump(): void {
  pumping = null;
  const box = layer('avvisi', 'notices');
  if (!queue.length) return;
  if (box.children.length >= MAX_VISIBLE) {
    pumping = setTimeout(pump, STAGGER_MS);
    return;
  }
  const { m, factor } = queue.shift()!;
  const el = noticeElement(m);
  el.style.animationDuration = `${360 / factor}ms`;
  box.append(el);
  setTimeout(() => {
    el.remove();
    if (queue.length && !pumping) pump();
  }, NOTICE_MS / Math.max(factor, 0.5));
  if (queue.length) pumping = setTimeout(pump, STAGGER_MS);
}

export function clearMoveEffects(){
  queue.length=0;
  if(pumping!==null)clearTimeout(pumping);
  pumping=null;
  document.querySelectorAll('.beat-mark,.air-coin,.money-delta,#avvisi > *,#momento > *').forEach(el=>{
    el.getAnimations().forEach(a=>a.cancel());
    el.remove();
  });
}

// Avvisi brevi in alto, in fila: al massimo due insieme, gli altri arrivano uno dopo l'altro.
export function showNotices(lines: Message[], durationFactor = 1): void {
  if (!Number.isFinite(durationFactor)) {
    // Conserva una ricevuta statica fino alla prossima mossa.
    const box = layer('avvisi', 'notices');
    box.replaceChildren(...lines.slice(-MAX_VISIBLE).map(line => {
      const row = noticeElement(line);
      row.style.animation = 'none';
      row.dataset.receipt = '';
      return row;
    }));
    return;
  }
  document.querySelectorAll('#avvisi [data-receipt]').forEach(row => row.remove());
  if (!lines.length) return;
  for (const m of lines) queue.push({ m, factor: durationFactor });
  queue.splice(0, Math.max(0, queue.length - MAX_QUEUE));
  if (!pumping) pump();
}

// Un momento forte: un cartello al centro per un paio di secondi.
export function showMoment(m: Moment, color: string, pace = 1): void {
  const box = layer('momento', 'moment-layer');
  box.replaceChildren();
  const el = document.createElement('div');
  el.className = 'moment';
  el.style.setProperty('--c', color);
  const icon = document.createElement('span');
  icon.className = 'moment-icon';
  icon.innerHTML = seal(m.msg.k === 'moment.bankrupt' ? 'mortgage' : m.msg.k === 'moment.hotel' ? 'hotel' : 'overview');
  const p = document.createElement('p');
  p.textContent = text(m.msg);
  el.append(icon, p);
  box.append(el);
  el.style.animationDuration = `${2600 / pace}ms`;
  icon.style.animationDuration = `${550 / pace}ms`;
  setTimeout(() => el.remove(), 2600 / pace);
}

// I soldi nella scheda del giocatore: il numero scorre fino al valore nuovo e compare "+200" o "−50".
export function animateMoney(root: ParentNode, changes: MoneyChange[], format: (n: number) => string, finalOf: (seat: number) => number, pace = 1): void {
  const reduced = motionReduced();
  for (const { seat, delta } of changes) {
    const el = root.querySelector<HTMLElement>(`.player[data-seat="${seat}"] .money`);
    if (!el) continue;
    const chip = document.createElement('span');
    chip.className = `money-delta ${delta > 0 ? 'up' : 'down'}`;
    chip.setAttribute('aria-hidden', 'true');
    chip.textContent = `${delta > 0 ? '+' : '−'}${format(Math.abs(delta))}`;
    el.before(chip);
    chip.style.animationDuration = `${1600 / pace}ms`;
    setTimeout(() => chip.remove(), 1600 / pace);
    if (reduced) continue;
    const end = finalOf(seat);
    const start = end - delta;
    const t0 = performance.now();
    const step = (now: number) => {
      if (!el.isConnected || !chip.isConnected) return;
      const k = Math.max(0, Math.min((now - t0) * pace / 600, 1));
      el.textContent = format(Math.round(start + (end - start) * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = format(start);
    requestAnimationFrame(step);
  }
}

export function momentText(m: Moment): string {
  return t(m.msg.k, m.msg.p);
}

// Ricevuta della mossa condivisa dalle due viste. Nessun timer sopravvive al salto.
export function showBeatSeals(script: import('../contracts/cycle3').StepPace) {
  const box = layer('beat-ribbon', 'beat-ribbon');
  box.replaceChildren();
  const reduced = motionReduced();
  const icons = {
    buy: 'tax', auctionEnd: 'auction', build: 'house', card: 'card', jail: 'lock',
    bankrupt: 'mortgage', project: 'trophy', move: 'flag', chain: 'calendar',
  } as const;
  let delay = 0;
  for (const { beat, skipped, ms } of script.beats) {
    if (skipped || !ms || !Object.hasOwn(icons,beat.type)) continue;
    if (beat.type === 'move' && !beat.passGo) continue;
    if (beat.type === 'project' && beat.project?.kind !== 'phase') continue;
    const mark = document.createElement('span');
    mark.className = 'beat-mark';
    mark.dataset.beat = beat.type;
    mark.innerHTML = toolIcon(icons[beat.type as keyof typeof icons]);
    box.append(mark);
    const start = beat.type==='card' ? 'perspective(220px) rotateY(90deg)'
      : beat.type==='auctionEnd' ? 'rotate(-65deg) translateY(-12px)'
      : beat.type==='build' ? 'translateY(18px) scaleY(.3)'
      : beat.type==='jail' ? 'translateY(-28px)' : 'scale(1.6) rotate(-12deg)';
    const effect = mark.animate([
      {opacity:0,transform:reduced?'none':start},
      {opacity:1,transform:'none',offset:.27},
      {opacity:1,transform:'none',offset:.72},
      {opacity:0,transform:reduced?'none':'translateY(-9px)'},
    ],{duration:reduced?150:Math.min(1100,ms*3),delay,fill:'both',easing:'ease-out'});
    effect.onfinish=()=>mark.remove();
    delay+=reduced?0:Math.min(110,ms/2);
  }
}
