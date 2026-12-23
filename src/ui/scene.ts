import type { Beat, Party } from '../contracts/cycle3';
import type { GameState } from '../engine';
import { board, currentBoard } from '../data';
import { cardText, deckName, getLang, groupName, spaceName, t } from '../i18n';
import { boardArt } from './boardArt';
import { playerColor } from './characters';
import { escapeHtml } from './printCard';
import tram from '../assets/tavolo/tram.svg';
import luce from '../assets/tavolo/luce.svg';
import acqua from '../assets/tavolo/acqua.svg';
import carta from '../assets/tavolo/carta.svg';
import './styles/scena.css';

// Le scene del tavolo: dadi lanciati, atti timbrati, monete, case che cadono al loro posto.
// Stanno in uno strato sopra il tabellone, non ricevono tocchi e non fanno aspettare nessuno:
// la mossa dopo (o un tocco) le cancella. Con "movimento ridotto" non partono proprio.
// Si animano solo transform e opacity.

const WORDS = {
  it: { sold: 'Venduto', full: 'Quartiere completo', bust: 'Bancarotta', free: 'Libero!', deal: 'Affare fatto', auction: 'All’asta!' },
  en: { sold: 'Sold', full: 'Full set', bust: 'Bankrupt', free: 'Free!', deal: 'It’s a deal', auction: 'Auction!' },
  es: { sold: 'Vendido', full: 'Barrio completo', bust: 'Bancarrota', free: '¡Libre!', deal: 'Trato hecho', auction: '¡Subasta!' },
};
const OUT = 'cubic-bezier(.16,1,.3,1)', IN = 'cubic-bezier(.6,0,.84,.3)', FALL = 'cubic-bezier(.5,0,.9,.6)';

const HOUSE = '<svg viewBox="0 0 48 48"><path d="M8 23v20h32V23L24 8z" fill="#2f9e5b"/><path d="M8 23v20h7V17z" fill="#1f7c45"/><path d="M4 25 24 6l20 19" fill="none" stroke="#381429" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 24v19h32V24M20 43V31h8v12" fill="#ffe3a0" fill-opacity=".001" stroke="#381429" stroke-width="3" stroke-linejoin="round"/><path d="M20 43V31h8v12z" fill="#ffd36a"/></svg>';
const HOTEL = '<svg viewBox="0 0 48 48"><path d="M7 12h34v32H7z" fill="#d5271c"/><path d="M7 12h9v32H7z" fill="#a81a16"/><path d="M4 12h40l-4-7H8z" fill="#f0b33c"/><path d="M13 19h5v5h-5zm9 0h5v5h-5zm9 0h5v5h-5zM13 28h5v5h-5zm18 0h5v5h-5zM21 30h7v14h-7z" fill="#fff0c4"/><path d="M7 12h34v32H7zM4 12h40l-4-7H8z" fill="none" stroke="#381429" stroke-width="3" stroke-linejoin="round"/></svg>';
const GAVEL = '<svg viewBox="0 0 96 96"><path d="m44 44 40 36" stroke="#381429" stroke-width="13" stroke-linecap="round"/><path d="m44 44 40 36" stroke="#a5672f" stroke-width="7" stroke-linecap="round"/><g transform="rotate(-48 38 38)"><path d="M14 26h48v24H14z" fill="#c98540"/><path d="M14 26h11v24H14zm37 0h11v24H51z" fill="#f0b33c"/><path d="M14 26h48v24H14zM25 26v24M51 26v24" fill="none" stroke="#381429" stroke-width="4" stroke-linejoin="round"/></g></svg>';

const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const FACE: Record<number, string> = { 1: '', 6: 'rotateY(180deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 2: 'rotateX(90deg)', 5: 'rotateX(-90deg)' };
const SHOW: Record<number, [number, number]> = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
const cube = () => `<span class="sc-cube">${[1, 2, 3, 4, 5, 6].map(v =>
  `<i style="transform:${FACE[v]} translateZ(calc(var(--d) / 2))">${PIPS[v].map(n => `<b style="grid-area:${Math.ceil(n / 3)}/${(n - 1) % 3 + 1}"></b>`).join('')}</i>`).join('')}</span>`;

type Point = { x: number; y: number };

export function openScene(state: GameState) {
  const stage = document.querySelector<HTMLElement>('.game .stage');
  const box = stage?.getBoundingClientRect();
  if (!stage || !box?.width || !stage.animate) return;
  const flat = !!stage.closest('.game2d');
  const small = box.width < 520;
  const layer = document.createElement('div');
  layer.id = 'scena';
  layer.ariaHidden = 'true';
  layer.className = small ? 'small' : '';
  document.body.append(layer);
  const running: Animation[] = [];
  const words = WORDS[getLang()] ?? WORDS.it;
  // il centro libero: sul computer con la vista 3D i pannelli coprono i lati, il centro resta quello
  // sul telefono il riquadro della mossa copre la parte bassa del tabellone: conta quello che si vede
  const dock = document.querySelector('.game.ph .ph-dock')?.getBoundingClientRect();
  const seen = dock?.height && dock.top > box.y && dock.left < box.x + box.width / 2 ? Math.min(box.height, dock.top - box.y) : box.height;
  const mid: Point = { x: box.x + box.width / 2, y: box.y + Math.max(small ? 118 : 0, seen * (flat ? .5 : .46)) };

  const add = (cls: string, html = '', at: Point = mid) => {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    el.style.left = `${at.x}px`;
    el.style.top = `${at.y}px`;
    layer.append(el);
    return el;
  };
  // ogni pezzo nasce invisibile e sparisce da solo quando la sua parte è finita
  const play = (el: Element, frames: Keyframe[], delay: number, duration: number, last = false) => {
    const a = el.animate(frames, { delay, duration, fill: 'both' });
    running.push(a);
    if (last) a.onfinish = () => el.remove();
    return a;
  };
  const middle = (el: Element | null): Point | undefined => {
    const r = el?.getBoundingClientRect();
    return r?.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : undefined;
  };
  const seat = (p?: Party | null) => typeof p === 'number' ? middle(document.querySelector(`:is(.player,.ph-p)[data-seat="${p}"] .portrait`)) : undefined;
  const cell = (id?: string) => id && flat ? stage.querySelector<HTMLElement>(`[data-space="${CSS.escape(id)}"]`) : null;
  const face = (p: number) => document.querySelector<HTMLImageElement>(`:is(.player,.ph-p)[data-seat="${p}"] .portrait-img`)?.src ?? '';
  const color = (p: number) => { const who = state.players[p]; return who ? playerColor(who) : '#c22318'; };
  const medal = (p: number, extra = '') => `<span class="sc-medal" style="--c:${escapeHtml(color(p))}"><img alt="" src="${face(p)}">${extra}</span>`;
  const deed = (id: string) => {
    const s = board.spaces.find(x => x.id === id);
    const g = s?.type === 'property' ? board.groups.find(x => x.id === s.group) : undefined;
    const fig = s?.type === 'station' ? tram : s?.type === 'utility' ? id.includes('acqu') ? acqua : luce : '';
    return `<span class="sc-band" style="background:${g?.color ?? '#ddd3cc'}">${fig ? `<img alt="" src="${fig}">` : ''}</span><strong>${escapeHtml(spaceName(id))}</strong>${s && 'price' in s ? `<em>${board.currency.symbol} ${s.price}</em>` : ''}`;
  };
  const dust = (at: Point, delay: number, ms: number, n = 7, reach = 34) => {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1 + (i + .5) / n);
      play(add('sc-dust', '', at), [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(.3)' },
        { opacity: .9, transform: `translate(calc(-50% + ${Math.cos(a) * reach * .5}px), calc(-50% + ${Math.sin(a) * reach * .25}px)) scale(1)`, offset: .25 },
        { opacity: 0, transform: `translate(calc(-50% + ${Math.cos(a) * reach}px), calc(-50% + ${Math.sin(a) * reach * .5}px)) scale(1.5)` },
      ], delay, ms, true);
    }
  };
  const C = 'translate(-50%,-50%) ';

  // ---------- le scene ----------

  function dice([a, b]: [number, number], at: number, ms: number) {
    const still = stage!.querySelector('.center-dice');
    if (still) play(still, [{ opacity: 0 }, { opacity: 0, offset: .96 }, { opacity: 1 }], at, ms * 1.75);
    [a, b].forEach((v, i) => {
      const gap = small ? 27 : 36, x = i ? gap : -gap;
      const sx = box!.width * (i ? .3 : .16), sy = Math.max(60, seen * .34);
      const [rx, ry] = SHOW[v];
      const el = add('sc-die', cube());
      const path = (u: number, lift: number) => `${C}translate(${x + sx * u}px,${sy * u - lift}px)`;
      play(el, [
        { opacity: 0, transform: path(1, 0), easing: 'cubic-bezier(.3,.5,.6,1)' },
        { opacity: 1, transform: path(.72, 50), offset: .1, easing: 'cubic-bezier(.4,0,.8,.6)' },
        { opacity: 1, transform: path(.34, 0), offset: .26, easing: 'cubic-bezier(.2,.6,.6,1)' },
        { opacity: 1, transform: path(.13, 24), offset: .37, easing: 'cubic-bezier(.4,0,.8,.6)' },
        { opacity: 1, transform: path(0, 0), offset: .5 },
        { opacity: 1, transform: path(0, 0), offset: .9 },
        { opacity: 0, transform: path(0, 0) },
      ], at + i * 30, ms * 1.85, true);
      play(el.firstElementChild!, [
        { transform: `rotateX(${rx - 540 - i * 90}deg) rotateY(${ry + 450}deg) rotateZ(70deg)`, easing: 'cubic-bezier(.2,.5,.4,1)' },
        { transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)`, offset: .52 },
        { transform: `rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(0deg)` },
      ], at + i * 30, ms * 1.85);
    });
  }

  function coins(from: Point, to: Point, amount: number, at: number, ms: number) {
    const n = amount >= 400 ? 9 : amount >= 150 ? 7 : amount >= 50 ? 5 : 3;
    const gap = Math.min(70, ms * .5 / n);
    for (let i = 0; i < n; i++) {
      const el = add('sc-coin', board.currency.symbol, from);
      const side = (i % 2 ? 1 : -1) * (14 + i * 4), dx = to.x - from.x, dy = to.y - from.y;
      play(el, Array.from({ length: 9 }, (_, j) => {
        const u = j / 8, arc = Math.sin(Math.PI * u);
        return { opacity: u === 0 || u === 1 ? 0 : 1, transform: `${C}translate(${dx * u + side * arc}px,${dy * u - 54 * arc}px) rotateY(${360 * u}deg) scale(${1 + .35 * arc})` };
      }), at + i * gap, ms * .9, true);
    }
  }

  // L'atto compare al centro, prende il timbro e vola da chi l'ha comprato.
  function sale(id: string, who: number, at: number, ms: number, gavel = false) {
    const end = seat(who) ?? mid, total = ms * 1.75;
    const start = middle(cell(id)) ?? { x: mid.x, y: mid.y + 60 };
    const el = add('sc-deed', deed(id) + `<span class="sc-stamp">${words.sold}</span>`);
    const from = `${C}translate(${start.x - mid.x}px,${start.y - mid.y}px) scale(.22)`;
    play(el, [
      { opacity: 0, transform: from, easing: OUT },
      { opacity: 1, transform: C + 'rotate(-3deg)', offset: .24 },
      { opacity: 1, transform: C + 'rotate(-3deg)', offset: .4 },
      { opacity: 1, transform: C + 'rotate(-3deg) scale(.95)', offset: .43 },
      { opacity: 1, transform: C + 'rotate(-3deg)', offset: .48 },
      { opacity: 1, transform: C + 'rotate(-3deg)', offset: .72, easing: IN },
      { opacity: 0, transform: `${C}translate(${end.x - mid.x}px,${end.y - mid.y}px) rotate(8deg) scale(.14)` },
    ], at, total, true);
    play(el.querySelector('.sc-stamp')!, [
      { opacity: 0, transform: 'rotate(-14deg) scale(2.4)' },
      { opacity: 0, transform: 'rotate(-14deg) scale(2.4)', offset: .33, easing: FALL },
      { opacity: 1, transform: 'rotate(-14deg) scale(1)', offset: .41 },
      { opacity: 1, transform: 'rotate(-14deg) scale(1)' },
    ], at, total);
    if (gavel) hammer(at, total * .5, { x: mid.x + (small ? 74 : 118), y: mid.y - 30 });
  }

  function hammer(at: number, ms: number, where: Point) {
    play(add('sc-gavel', GAVEL, where), [
      { opacity: 0, transform: C + 'rotate(46deg)', easing: OUT },
      { opacity: 1, transform: C + 'rotate(46deg)', offset: .2, easing: FALL },
      { opacity: 1, transform: C + 'rotate(-12deg)', offset: .4 },
      { opacity: 1, transform: C + 'rotate(20deg)', offset: .56, easing: FALL },
      { opacity: 1, transform: C + 'rotate(-12deg)', offset: .7 },
      { opacity: 1, transform: C + 'rotate(-12deg)', offset: .88 },
      { opacity: 0, transform: C + 'rotate(-12deg)' },
    ], at, ms, true);
  }

  function auction(id: string | undefined, at: number, ms: number) {
    const total = ms * 1.9;
    if (id) play(add('sc-deed', deed(id)), [
      { opacity: 0, transform: C + 'translateY(40px) scale(.8)', easing: OUT },
      { opacity: 1, transform: C, offset: .2 }, { opacity: 1, transform: C, offset: .84, easing: IN },
      { opacity: 0, transform: C + 'translateY(-20px) scale(.92)' },
    ], at, total, true);
    banner(words.auction, '#c22318', at, total, small ? 92 : 128);
    hammer(at + total * .08, total * .85, { x: mid.x + (small ? 74 : 118), y: mid.y - 30 });
  }

  function banner(text: string, tint: string, at: number, total: number, dy = 0) {
    const el = add('sc-banner', escapeHtml(text), { x: mid.x, y: mid.y + dy });
    el.style.setProperty('--c', tint);
    play(el, [
      { opacity: 0, transform: C + 'scaleX(.3)', easing: OUT }, { opacity: 1, transform: C, offset: .22 },
      { opacity: 1, transform: C, offset: .82, easing: IN }, { opacity: 0, transform: C + 'scaleX(.8)' },
    ], at, total, true);
  }

  function build(id: string | undefined, houses: number, at: number, ms: number) {
    const target = cell(id);
    const spot = middle(target?.querySelector('.band') ?? target ?? null);
    if (!spot) return;
    const el = add('sc-house', houses >= 5 ? HOTEL : HOUSE, spot);
    play(el, [
      { opacity: 0, transform: 'translate(-50%,-240%) scale(1.5)', easing: FALL },
      { opacity: 1, transform: 'translate(-50%,-200%) scale(1.5)', offset: .1, easing: FALL },
      { opacity: 1, transform: 'translate(-50%,-68%) scale(1.5)', offset: .34 },
      { opacity: 1, transform: 'translate(-50%,-56%) scale(1.72,1.2)', offset: .4 },
      { opacity: 1, transform: 'translate(-50%,-68%) scale(1.5)', offset: .5 },
      { opacity: 1, transform: 'translate(-50%,-68%) scale(1.5)', offset: .8, easing: IN },
      { opacity: 0, transform: 'translate(-50%,-50%) scale(.5)' },
    ], at, ms * 1.7, true);
    dust(spot, at + ms * .56, ms * .8, 8, 44);
  }

  function card(id: string, deck: string, at: number, ms: number) {
    const art = boardArt(currentBoard());
    const el = add('sc-card', `<div class="sc-flip" data-deck="${escapeHtml(deck)}">
      <div class="sc-back"><img alt="" src="${carta}"><b>${escapeHtml(deckName(deck))}</b></div>
      <div class="sc-front">${art ? `<span class="sc-cover" style="background-image:url(${art})"></span>` : ''}<b>${escapeHtml(deckName(deck))}</b><p>${escapeHtml(cardText(id))}</p></div></div>`);
    const total = ms * 1.35;
    play(el, [
      { opacity: 0, transform: C + 'translateY(70px) scale(.45)', easing: OUT },
      { opacity: 1, transform: C, offset: .2 }, { opacity: 1, transform: C, offset: .88, easing: IN },
      { opacity: 0, transform: C + 'translateY(26px) scale(.9)' },
    ], at, total, true);
    play(el.firstElementChild!, [
      { transform: 'rotateY(-180deg)' }, { transform: 'rotateY(-180deg)', offset: .14, easing: 'cubic-bezier(.5,0,.2,1)' },
      { transform: 'rotateY(0deg)', offset: .4 }, { transform: 'rotateY(0deg)' },
    ], at, total);
  }

  function jail(who: number, inside: boolean, at: number, ms: number) {
    const el = add('sc-cell', medal(who, '<span class="sc-bars"></span>'));
    const total = ms * 1.9, bars = el.querySelector('.sc-bars')!;
    play(el, [
      { opacity: 0, transform: C + 'scale(.7)', easing: OUT }, { opacity: 1, transform: C, offset: .16 },
      ...(inside ? [{ opacity: 1, transform: C, offset: .36 }, { opacity: 1, transform: C + 'translateY(7px)', offset: .4 }] : []),
      { opacity: 1, transform: C, offset: .46 }, { opacity: 1, transform: C, offset: .85, easing: IN }, { opacity: 0, transform: C + 'scale(.92)' },
    ], at, total, true);
    play(bars, inside
      ? [{ transform: 'translateY(-105%)' }, { transform: 'translateY(-105%)', offset: .18, easing: FALL }, { transform: 'none', offset: .37 }, { transform: 'none' }]
      : [{ transform: 'none' }, { transform: 'none', offset: .24, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: 'translateY(-105%)', offset: .56 }, { transform: 'translateY(-105%)' }], at, total);
    banner(inside ? t('overview.inJail') : words.free, inside ? '#5b1d30' : '#1d6b46', at + total * .12, total * .86, small ? 74 : 104);
  }

  function complete(group: string, who: number, at: number, ms: number) {
    const g = board.groups.find(x => x.id === group);
    const all = board.spaces.filter(x => x.type === 'property' && x.group === group);
    const total = ms * 1.7;
    all.forEach((x, i) => {
      const el = cell(x.id);
      const r = el?.getBoundingClientRect();
      if (!r) return;
      const glow = add('sc-glow', '', { x: r.x, y: r.y });
      glow.style.width = `${r.width}px`; glow.style.height = `${r.height}px`;
      play(glow, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1.08)', offset: .3 }, { opacity: .85, transform: 'none', offset: .7 }, { opacity: 0, transform: 'none' }], at + i * 90, total * .8, true);
    });
    const fan = add('sc-fan', all.map((x, i) => `<span class="sc-deed" style="rotate:${(i - (all.length - 1) / 2) * 5}deg;translate:${(i - (all.length - 1) / 2) * (small ? 88 : 126)}px 0">${deed(x.id)}</span>`).join(''));
    play(fan, [{ opacity: 0, transform: C + 'translateY(50px) scale(.7)', easing: OUT }, { opacity: 1, transform: C, offset: .25 }, { opacity: 1, transform: C, offset: .82, easing: IN }, { opacity: 0, transform: C + 'translateY(-16px)' }], at, total, true);
    banner(`${words.full}: ${groupName(group)}`, g?.color ?? color(who), at + total * .1, total * .88, small ? 92 : 132);
  }

  function trade([a, b]: number[], at: number, ms: number) {
    if (b === undefined) return;
    const total = ms * 1.6, w = small ? 62 : 96;
    for (const [p, k] of [[a, -1], [b, 1]] as const) {
      play(add('sc-cell', medal(p)), [
        { opacity: 0, transform: `${C}translateX(${k * w * 2}px)`, easing: OUT },
        { opacity: 1, transform: `${C}translateX(${k * w * .62}px)`, offset: .3 },
        { opacity: 1, transform: `${C}translateX(${k * w * .62}px)`, offset: .82, easing: IN },
        { opacity: 0, transform: `${C}translateX(${k * w * .8}px)` },
      ], at, total, true);
    }
    const pa = { x: mid.x - w * .62, y: mid.y }, pb = { x: mid.x + w * .62, y: mid.y };
    coins(pa, pb, 60, at + total * .28, total * .4);
    coins(pb, pa, 60, at + total * .34, total * .4);
    banner(words.deal, '#1d6b46', at + total * .2, total * .78, small ? 66 : 96);
  }

  function bust(who: number, at: number, ms: number) {
    const total = ms * 1.6;
    const el = add('sc-cell bust', medal(who, `<span class="sc-stamp">${words.bust}</span>`));
    play(el, [
      { opacity: 0, transform: C + 'scale(.8)', easing: OUT }, { opacity: 1, transform: C, offset: .15 }, { opacity: 1, transform: C, offset: .33 },
      { opacity: 1, transform: C + 'scale(.93)', offset: .37 }, { opacity: 1, transform: C, offset: .44 }, { opacity: 1, transform: C, offset: .84, easing: IN }, { opacity: 0, transform: C + 'translateY(40px)' },
    ], at, total, true);
    play(el.querySelector('.sc-stamp')!, [
      { opacity: 0, transform: 'rotate(-12deg) scale(3)' }, { opacity: 0, transform: 'rotate(-12deg) scale(3)', offset: .22, easing: FALL },
      { opacity: 1, transform: 'rotate(-12deg) scale(1)', offset: .35 }, { opacity: 1, transform: 'rotate(-12deg) scale(1)' },
    ], at, total);
  }

  function run(b: Beat, at: number, ms: number) {
    const me = b.players[0];
    switch (b.type) {
      case 'dice': if (flat && b.dice) dice(b.dice, at, ms); break;
      case 'payment': {
        // tra due giocatori volano già le monete della vista; qui quelle da e verso la banca
        if (typeof b.from === 'number' && typeof b.to === 'number') break;
        const go = b.from === 'bank' ? middle(cell(board.spaces[0].id)) : undefined;
        const from = seat(b.from) ?? (b.reason === 'salary' && go || mid), to = seat(b.to) ?? mid;
        if (from !== to && b.amount) coins(from, to, b.amount, at, ms * 1.25);
        break;
      }
      case 'buy': if (b.spaces[0]) sale(b.spaces[0], me, at, ms); break;
      case 'auctionStart': auction(b.spaces[0], at, ms); break;
      case 'auctionEnd': if (b.spaces[0] && me !== undefined) sale(b.spaces[0], me, at, ms, true); break;
      case 'build': build(b.spaces[0], b.houses ?? 1, at, ms); break;
      case 'card': if (b.card?.deck && b.card.option === undefined) card(b.card.id, b.card.deck, at, ms); break;
      case 'jail': jail(me, b.jail === 'in', at, ms); break;
      case 'groupComplete': if (b.msg?.p?.group) complete(String(b.msg.p.group), me, at + ms * .3, ms); break;
      case 'trade': if (b.trade === 'accepted') trade(b.players, at, ms); break;
      case 'bankrupt': bust(me, at, ms); break;
    }
  }
  return { run, close: () => { running.forEach(a => a.cancel()); layer.remove(); } };
}
