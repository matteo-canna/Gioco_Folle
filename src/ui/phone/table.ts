// La partita sul telefono (pezzo di codice a parte: si scarica solo sugli schermi stretti).
// Una colonna sola, sempre nello stesso ordine: giocatori con i loro soldi, tabellone, ultima cosa
// successa, riquadro "tocca a te" con la mossa da fare, cinque sezioni in basso. Il tabellone non
// cambia mai misura: le decisioni lunghe (asta, debito, scambio) crescono sopra di lui, e le sezioni
// si aprono come fogli tra i giocatori e la barra in basso.
import { board, cards } from '../../data';
import {
  actingPlayer, computeRent, debtOptions, heroBuildCost, heroBuyPrice, heroJailFine, HOTEL, landmarkPrice, liquidationValue, MAX_COUNTERS, MIN_BID, minRaise,
  netWorth, ownsWholeGroup, sharesOf, unmortgageCost, type GameContext, type GameState, type Space, type TradeSide,
} from '../../engine';
import { MAX_JAIL_ATTEMPTS } from '../../engine/state';
import { groupName, spaceName, t, text, type MsgKey } from '../../i18n';
import { inkOn, playerColor } from '../characters';
import { toolIcon, type ToolIconName } from '../mapTools';
import { canBuild, groupStep, housesLabel, legal, streets, tx } from '../mobileKit';
import { operationStyle } from '../operationStyle';
import { SPEEDS } from '../prefs';
import {
  escapeHtml, groupColor, groupSymbol, money, playerBadge, renderDice, renderEvents, renderLoanControls, renderPlayers, renderSpaceCard, renderTurnActions,
  tradeableSpaces, tradeRecapHtml, tradeSummaryHtml, type TradeDraft,
} from '../view';
import { px, type PhoneText } from './texts';
import './phone.css';

export { px } from './texts';
export type PhoneTab = 'table' | 'mine' | 'trade' | 'players' | 'menu' | 'log';

// Quello che main.ts sa e che qui serve per disegnare.
export interface PhoneView {
  // chi tiene in mano il telefono (null: guarda soltanto)
  seat: number | null;
  // tocca a chi tiene il telefono, e può usare i comandi del turno
  playing: boolean;
  // al posto dei comandi quando gioca un altro dispositivo (html, vuoto se non serve)
  waiting: string;
  tab: PhoneTab;
  selected: string | null;
  draft: TradeDraft | null;
  canTrade: boolean;
  error: string;
  newsFrom: number;
  secretRevealed: boolean;
  online: boolean;
  forecastSeat: number | null;
  canUndo: boolean;
  view: { three: boolean; webgl: boolean; follow: boolean; sky: string; speed: string; sfx: boolean; music: boolean; photo: boolean };
  // pezzi già pronti, usati anche sul computer
  pills: string;
  tip: string;
  help: string;
  canAdvise: boolean;
  alerts: number;
  tasks: string;
  plan: string;
  says: string;
  secret: string;
  hand: string;
  style: string;
  finalShow: string;
  // voci del menu della partita (salvataggi, posti, segnalazione, uscita)
  menu: string;
}

const ctx = (): GameContext => ({ board, cards });
const E = escapeHtml;
const bold = (s: string) => `<b>${E(s)}</b>`;

const TABS: [PhoneTab, ToolIconName, PhoneText][] = [
  ['table', 'dice', 'table'], ['mine', 'house', 'mine'], ['trade', 'trade', 'trade'], ['players', 'pawn', 'players'], ['menu', 'settings', 'menu'],
];

// Struttura fissa della pagina: tra una mossa e l'altra si riempiono solo i pezzi cambiati.
export function shell(stage: string, mode: '2d' | '3d'): string {
  return `
    <div class="game game${mode} ph">
      <div class="ph-players" role="list" aria-label="${px('players')}"></div>
      <div class="stage">${stage}
        <div class="ph-tools"></div>
        ${mode === '3d' ? `<button class="leave-film" data-action="cinema">${toolIcon('backward')} ${t('tools.return')}</button>` : ''}
      </div>
      <div class="ph-dock">
        <div class="operations ph-feedback"><div class="operation-feedback" aria-hidden="true"></div></div>
        <button type="button" class="ph-news" data-action="tab" data-tab="log"></button>
        <section class="ph-panel paper-surface" aria-label="${px('table')}"></section>
        <div class="actions ph-skip paper-surface" data-skip="${px('skip')}"></div>
      </div>
      <section class="ph-sheet paper-surface" hidden></section>
      <div class="card-slot"></div>
      <nav class="ph-tabs" aria-label="${px('nav')}"></nav>
      <div class="modal-slot"></div>
      <div class="final-slot"></div>
      <div class="handoff-slot"></div>
    </div>`;
}

// Scrive un pezzo solo se è cambiato: così scorrimento, caselle spuntate e testo in scrittura restano.
const written = new WeakMap<Element, string>();
function put(el: Element, html: string): boolean {
  if (written.get(el) === html) return false;
  written.set(el, html);
  el.innerHTML = html;
  return true;
}

let pendingNews: (() => void) | null = null;
// Da chiamare quando la pedina è arrivata: solo allora si racconta che cosa è successo.
export function settle(): void {
  pendingNews?.();
  pendingNews = null;
}

export function fill(game: HTMLElement, s: GameState, v: PhoneView): void {
  const $ = (sel: string) => game.querySelector<HTMLElement>(sel)!;
  put($('.ph-players'), playersHtml(s, v));
  put($('.ph-tools'), toolsHtml(s, v));
  put($('.ph-panel'), panelHtml(s, v));
  put($('.ph-skip'), `<strong>${px('moving', { name: E(s.players[s.current].name) })}</strong><span>${px('skip')}</span>`);
  put($('.ph-tabs'), tabsHtml(v));
  const sheet = $('.ph-sheet');
  const tab = v.tab === 'table' ? '' : v.tab;
  const opened = sheet.dataset.tab !== tab;
  sheet.hidden = !tab;
  sheet.dataset.tab = tab;
  put(sheet, tab ? sheetHtml(s, v) : '');
  if (opened) sheet.scrollTop = 0;
  const card = $('.card-slot');
  if (put(card, v.selected ? renderSpaceCard(s, v.selected) : '')) card.querySelector('.property-details')?.setAttribute('open', '');
  const actor = $('.ph-players .now');
  const strip = $('.ph-players');
  if (actor && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = actor.offsetLeft - strip.clientWidth / 2 + actor.offsetWidth / 2;
  const news = newsHtml(s, v);
  pendingNews = () => void put($('.ph-news'), news);
  // nel 3D la pedina parte subito dopo il disegno: si aspetta di sapere se si sta muovendo
  if (!written.has($('.ph-news'))) settle();
  else setTimeout(() => {
    if (!game.classList.contains('busy')) settle();
  }, 0);
}

// ---------- giocatori ----------
function playersHtml(s: GameState, v: PhoneView): string {
  const now = s.phase === 'gameOver' ? s.winner : actingPlayer(s);
  return s.players.map((p) => `<button type="button" role="listitem" class="ph-p ${p.id === now ? 'now' : ''} ${p.bankrupt ? 'out' : ''} ${p.id === v.seat ? 'me' : ''}" data-seat="${p.id}" data-action="tab" data-tab="players" style="--c:${playerColor(p)}"
      aria-label="${E(`${p.name}, ${money(p.money)}${p.id === now ? ', ' + t('player.onTurn') : ''}`)}">${playerBadge(s, p.id)}<span class="ph-pt"><span class="ph-pn">${E(p.name)}</span><b data-turn-money="${p.id}" class="${p.money < 0 ? 'negative' : ''}">${money(p.money)}</b></span></button>`).join('');
}

// ---------- pulsanti sul tabellone ----------
function toolsHtml(s: GameState, v: PhoneView): string {
  const max = s.rules?.maxRounds;
  const button = (action: string, icon: ToolIconName, label: string, word: string) =>
    `<button type="button" data-action="${action}" aria-label="${E(label)}">${toolIcon(icon)}<span aria-hidden="true">${word}</span></button>`;
  return `<span class="ph-round"><span>${max ? px('roundOf', { n: s.round, max }) : px('round', { n: s.round })}</span>${s.rules?.parkPot ? `<span>${px('pot', { amount: money(s.pot) })}</span>` : ''}${v.pills}</span>
    <span class="ph-views">${v.view.three ? button('camera', v.view.follow ? 'overview' : 'follow', t(v.view.follow ? 'tools.overview' : 'tools.follow'), px(v.view.follow ? 'whole' : 'follow')) : ''}
    ${v.view.webgl ? button('toggleView', v.view.three ? 'grid' : 'cube', t(v.view.three ? 'tools.view2d' : 'tools.view3d'), v.view.three ? '2D' : '3D') : ''}</span>`;
}

// ---------- che cosa è successo ----------
function newsHtml(s: GameState, v: PhoneView): string {
  const total = s.eventCount ?? s.log.length;
  const fresh = Math.min(s.log.length, Math.max(1, total - v.newsFrom));
  const lines = s.log.slice(-fresh).reverse();
  const quiet = (l: (typeof lines)[number]) => ['dice', 'move'].includes(operationStyle(l).category);
  const line = lines.find((l) => !quiet(l)) ?? lines.find((l) => typeof l === 'string' || l.k !== 'log.turn') ?? lines[0];
  if (!line) return `<span class="ph-news-t">${px('start')}</span>`;
  const { category, icon } = operationStyle(line);
  return `<span class="operation-icon" data-operation="${category}" aria-hidden="true">${toolIcon(icon)}</span><span class="ph-news-t"><span class="sr-only">${px('news')}: </span>${E(text(line))}</span>${
    fresh > 1 ? `<span class="ph-news-n">${px('more', { n: fresh - 1 })}</span>` : `<span class="ph-news-n" aria-hidden="true">${toolIcon('collection')}</span>`}`;
}

// ---------- riquadro della mossa ----------
const act = (action: string, label: string, cls = '', attrs = '') => `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;

interface Move {
  title: string;
  sub?: string;
  body?: string;
  buttons?: string;
  // colore della via di cui si parla
  color?: string | null;
}

function panelHtml(s: GameState, v: PhoneView): string {
  const m = move(s, v);
  const chips = [
    s.lastRoll && s.phase !== 'auction' && !s.trade ? `<span class="ph-dice" title="${px('dice', { n: s.lastRoll[0] + s.lastRoll[1] })}">${renderDice(s)}</span>` : '',
    v.canUndo ? `<button type="button" class="ph-chip" data-action="undo" aria-label="${E(px('undo'))}">${toolIcon('back')}</button>` : '',
    v.canAdvise ? `<button type="button" class="ph-chip ${v.alerts ? 'alert' : ''}" data-action="advice" aria-label="${E(px('advice'))}">${toolIcon('help')}</button>` : '',
    v.says ? `<button type="button" class="ph-chip" data-action="toggleSays" aria-label="${E(px('chat'))}" aria-expanded="${v.says.includes('says-list')}">${CHAT}</button>` : '',
  ].join('');
  return `<header class="ph-head" ${m.color ? `style="--g:${m.color}"` : ''}><div><h2>${m.title}</h2>${m.sub ? `<p>${m.sub}</p>` : ''}</div><div class="ph-chips">${chips}</div></header>
    ${v.says.includes('says-list') ? v.says : ''}
    ${m.body ? `<div class="ph-body">${m.body}</div>` : ''}
    ${v.error && v.tab !== 'trade' ? `<p class="error" role="alert">${E(v.error)}</p>` : ''}
    ${m.buttons ? `<div class="actions ph-acts" data-skip="${px('skip')}">${m.buttons}</div>` : !v.playing ? '<div class="actions waiting" hidden></div>' : ''}
    ${v.help}${v.tip}${v.tasks}${v.plan}`;
}

const CHAT = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v12H11l-5 4v-4H4z"/></svg>';

function move(s: GameState, v: PhoneView): Move {
  if (s.phase === 'gameOver') {
    return { title: t('turn.wins', { name: E(s.players[s.winner!].name) }), buttons: `${v.finalShow}${act('newGame', t('btn.newGame'), v.finalShow ? '' : 'primary')}` };
  }
  const actor = actingPlayer(s);
  const p = s.players[actor];
  const name = E(p.name);
  if (s.trade) return tradeMove(s, v, actor);
  if (s.phase === 'auction' && !s.auction?.secret) return auctionMove(s, v, actor);
  if (!v.playing) {
    return { title: px('plays', { name }), sub: v.waiting || (p.bot ? E(t(`quip.${p.bot.style}` as MsgKey)) : px('think')), body: `<p class="ph-idle">${px('watch')}</p>` };
  }
  const space = board.spaces[p.position];
  if (s.phase === 'roll') {
    if (p.inJail) {
      const fine = heroJailFine(s, p.id);
      return {
        title: px('jail'),
        sub: px('jailTry', { n: p.jailAttempts + 1, max: MAX_JAIL_ATTEMPTS }),
        buttons: act('roll', `${toolIcon('dice')} ${t('btn.tryDouble')}`, 'primary') + act('payJailFine', t('btn.payFine', { amount: money(fine) }), '', p.money < fine ? 'disabled' : '') +
          (p.jailCards.length ? act('useJailCard', t('btn.useJailCard')) : ''),
        body: loans(s, p.id),
      };
    }
    return {
      title: s.extraRoll ? px('again') : v.seat !== null && s.players.filter((o) => !o.isBot).length === 1 ? px('yourTurn') : px('turnOf', { name }),
      sub: px('youAre', { space: bold(spaceName(space.id)) }),
      buttons: act('roll', `${toolIcon('dice')} ${s.extraRoll ? t('btn.rollAgain') : t('btn.roll')}`, 'primary') + buildShortcut(s),
      body: loans(s, p.id),
    };
  }
  if (s.phase === 'buy' && 'price' in space) return buyMove(s, p.id, space);
  if (s.phase === 'endTurn') {
    if (p.money < 0) return debtMove(s, p.id);
    const own = s.ownership[space.id];
    const sub = own && own.owner !== p.id && !own.mortgaged && space.type !== 'utility'
      ? px('ownedBy', { name: bold(s.players[own.owner].name), amount: money(computeRent(s, ctx(), space.id, 7)) })
      : canBuild(s, ctx()) ? px('canBuild') : own?.owner === p.id ? px('ownedMine') : px('free');
    return { title: px('arrived', { space: E(spaceName(space.id)) }), sub, color: groupColor(space), buttons: act('endTurn', t('btn.endTurn'), 'primary') + buildShortcut(s), body: loans(s, p.id) };
  }
  // carta a scelta, ipoteche ricevute, asta segreta: gli stessi comandi del computer
  return { title: px('turnOf', { name }), buttons: renderTurnActions(s, { secretRevealed: v.secretRevealed, online: v.online }) };
}

function buildShortcut(s: GameState): string {
  return canBuild(s, ctx()) ? act('openBuild', `${toolIcon('house')} ${px('build')}`) : '';
}

function loans(s: GameState, seat: number): string {
  const html = renderLoanControls(s, seat);
  return html ? `<details class="ph-more" data-panel="ph-loans"><summary>${toolIcon('vault')} ${px('loans')}</summary><div class="actions">${html}</div></details>` : '';
}

function groupStreets(space: Space): Space[] {
  return space.type === 'property' ? streets(ctx(), space.group) : board.spaces.filter((x) => x.type === space.type);
}

function firstRent(space: Space): string {
  if (space.type === 'property' || space.type === 'station') return px('rent', { amount: money(space.rent[0]) });
  return space.type === 'utility' ? t('space.utilityRent', { a: space.diceMultiplier[0], b: space.diceMultiplier[1] }) : '';
}

function buyMove(s: GameState, seat: number, space: Space & { price: number }): Move {
  const p = s.players[seat];
  const price = heroBuyPrice(s, seat, space.price);
  const group = groupStreets(space);
  const mine = group.filter((x) => s.ownership[x.id]?.owner === seat).length;
  const have = space.type === 'property' && mine === group.length - 1 ? `<strong class="good">${px('completes')}</strong>` : px('have', { n: mine, total: group.length });
  const short = p.money < price;
  return {
    title: E(spaceName(space.id)),
    sub: `${firstRent(space)}, ${have}`,
    color: groupColor(space) ?? '#7b6a5c',
    body: `<p class="ph-after ${short ? 'bad' : ''}">${short ? px('short', { amount: `<b>${money(price - p.money)}</b>` }) : px('left', { amount: `<b>${money(p.money - price)}</b>` })}</p>${short ? loans(s, seat) : ''}`,
    buttons: act('buy', px('buy', { amount: money(price) }), 'primary', short ? 'disabled' : '') + act('decline', px('auctionIt')) + act('', '<i aria-hidden="true">i</i>', 'ph-info', `data-space="${space.id}" aria-label="${E(t('table.spaceDetails'))}"`).replace('data-action=""', ''),
  };
}

function auctionMove(s: GameState, v: PhoneView, actor: number): Move {
  const a = s.auction!;
  const space = board.spaces.find((x) => x.id === a.spaceId)!;
  const p = s.players[actor];
  const leader = a.highestBidder === null ? null : s.players[a.highestBidder];
  let buttons = '';
  if (v.playing) {
    const step = minRaise(s);
    const base = Math.max(MIN_BID, a.highestBid);
    const amounts = (a.highestBid === 0 ? [0, step * 4, step * 9] : [step, step * 5, step * 10]).map((d) => base + d);
    buttons = amounts.map((n, i) => act('bid', i ? money(n) : px('bid', { amount: money(n) }), i ? '' : 'primary', `data-amount="${n}" ${n > p.money ? 'disabled' : ''} ${i ? `aria-label="${E(px('bid', { amount: money(n) }))}"` : ''}`)).join('') + act('pass', px('pass'), 'ph-quiet');
  }
  return {
    title: px('auction', { space: E(spaceName(space.id)) }),
    sub: `${'price' in space ? px('worth', { amount: money(space.price) }) + '. ' : ''}${v.playing ? px('yourBid', { amount: `<b>${money(p.money)}</b>` }) : px('bidTurn', { name: bold(p.name) })}`,
    color: groupColor(space) ?? '#7b6a5c',
    body: `<div class="ph-bid"><span>${px('highest')}</span><b>${leader ? money(a.highestBid) : px('none')}</b>${leader ? `<span class="ph-by">${playerBadge(s, leader.id, 'token')} ${E(leader.name)}</span>` : ''}</div>
      <ul class="ph-bidders">${a.bidders.map((id) => `<li class="${id === actor ? 'now' : ''}">${playerBadge(s, id, 'token')} ${E(s.players[id].name)}</li>`).join('')}</ul>`,
    buttons,
  };
}

function sideHtml(side: TradeSide): string {
  const parts = side.spaces.map((id) => {
    const sp = board.spaces.find((x) => x.id === id)!;
    return `<li style="--g:${groupColor(sp) ?? '#7b6a5c'}">${E(spaceName(id))}</li>`;
  });
  if (side.money) parts.unshift(`<li class="cash">${money(side.money)}</li>`);
  if (side.jailCards) parts.push(`<li>${t('trade.jailCardLabel')}${side.jailCards > 1 ? ` ×${side.jailCards}` : ''}</li>`);
  for (const g of side.shares ?? []) parts.push(`<li>${toolIcon('chart')} ${E(groupName(g))}</li>`);
  return parts.length ? `<ul>${parts.join('')}</ul>` : `<p>${px('nothing')}</p>`;
}

function tradeMove(s: GameState, v: PhoneView, actor: number): Move {
  const tr = s.trade!;
  const from = E(s.players[tr.from].name);
  const to = E(s.players[tr.to].name);
  // si legge dal punto di vista di chi deve rispondere
  return {
    title: v.playing ? px('offers', { name: from }) : px('considers', { name: E(s.players[actor].name) }),
    sub: v.waiting,
    body: `<div class="ph-swap"><div class="get"><h3>${v.playing ? px('youGet') : px('gets', { name: to })}</h3>${sideHtml(tr.give)}</div><div class="give"><h3>${v.playing ? px('youGive') : px('gives', { name: to })}</h3>${sideHtml(tr.get)}</div></div>
      <div class="ph-verdict">${tradeSummaryHtml(s, tr)}</div>`,
    buttons: v.playing ? act('acceptTrade', t('btn.accept'), 'primary') + ((tr.counters ?? 0) < MAX_COUNTERS ? act('counterTrade', t('btn.counter')) : '') + act('rejectTrade', t('btn.reject')) : '',
  };
}

function debtMove(s: GameState, seat: number): Move {
  const debt = -s.players[seat].money;
  const all = liquidationValue(s, { ...ctx(), rng: Math.random }, seat);
  const lost = all < debt;
  const options = debtOptions(s, { ...ctx(), rng: Math.random }, seat).map(({ action, gain }) => {
    if (action.type === 'sellShare' || action.type === 'sellLandmark') {
      return act(action.type, `<span>${E(t(action.type === 'sellShare' ? 'debt.sellShare' : 'debt.sellLandmark', { group: action.group }))}</span><b>+${money(gain)}</b>`, '', `data-group="${action.group}"`);
    }
    const id = 'spaceId' in action ? action.spaceId : '';
    return act(action.type, `<span>${t(action.type === 'sell' ? 'debt.sellOn' : 'debt.mortgage', { space: E(spaceName(id)) })}</span><b>+${money(gain)}</b>`, '', `data-space="${id}"`);
  }).join('');
  return {
    title: s.creditor === null ? px('debtBank', { amount: money(debt) }) : px('debt', { amount: money(debt), name: E(s.players[s.creditor].name) }),
    sub: px(lost ? 'debtNo' : 'debtCan', { amount: money(all) }),
    body: `${!lost && options ? `<p class="ph-idle">${px('debtPick')}</p><div class="actions ph-options">${options}</div>` : ''}${loans(s, seat)}`,
    buttons: lost
      ? (someoneElse(s) ? act('tab', `${toolIcon('trade')} ${t('btn.openTrade')}`, 'primary', 'data-tab="trade"') : '') + act('bankrupt', t('btn.bankrupt'), 'danger')
      : act('coverDebt', px('debtAuto'), 'primary') + act('tab', `${toolIcon('trade')} ${px('trade')}`, '', 'data-tab="trade"'),
  };
}
const someoneElse = (s: GameState) => s.players.some((o) => o.id !== s.current && !o.bankrupt);

// ---------- barra in basso ----------
function tabsHtml(v: PhoneView): string {
  const current = v.tab === 'log' ? 'table' : v.tab;
  return TABS.map(([id, icon, label]) => `<button type="button" data-action="tab" data-tab="${id}" ${id === current ? 'aria-current="page"' : ''}>${toolIcon(icon)}<span>${px(label)}</span>${id === 'table' && v.playing && current !== 'table' ? '<i class="ph-dot"></i>' : ''}</button>`).join('');
}

// ---------- fogli ----------
function sheetHtml(s: GameState, v: PhoneView): string {
  const [title, body] = {
    mine: () => [px('mine'), mineHtml(s, v)],
    trade: () => [px('trade'), tradeHtml(s, v)],
    players: () => [px('players'), `<button type="button" class="ph-row" data-action="openOverview">${toolIcon('chart')}<span>${px('compare')}</span></button><div class="players-list">${renderPlayers(s, v.forecastSeat)}</div>`],
    menu: () => [px('menu'), menuHtml(s, v)],
    log: () => [px('log'), logHtml(s, v)],
    table: () => ['', ''],
  }[v.tab]();
  return `<header class="ph-sheet-head"><h2>${title}</h2><button type="button" class="ph-chip" data-action="tab" data-tab="table" aria-label="${px('close')}">${toolIcon('close')}</button></header>${body}`;
}

function logHtml(s: GameState, v: PhoneView): string {
  const total = s.eventCount ?? s.log.length;
  return `<div class="operations"><button type="button" class="ph-row" data-action="copyLog">${toolIcon('save')}<span>${t('log.copy')}</span></button>
    <ol class="log ph-log" reversed start="${total}">${s.log.slice().reverse().map((l, i) => {
      const { category, icon } = operationStyle(l);
      return `<li data-operation="${category}" class="${total - i > v.newsFrom ? 'recent' : ''}"><span class="operation-icon" aria-hidden="true">${toolIcon(icon)}</span><span>${E(text(l))}</span></li>`;
    }).join('')}</ol></div>`;
}

// Le vie di chi tiene il telefono, quartiere per quartiere, con quello che manca per completarlo.
function mineHtml(s: GameState, v: PhoneView): string {
  const seat = v.seat ?? s.current;
  const me = s.players[seat];
  const c = ctx();
  const owned = board.spaces.filter((sp) => s.ownership[sp.id]?.owner === seat);
  const manage = v.playing && s.current === seat && !s.trade && ['roll', 'buy', 'endTurn'].includes(s.phase);
  const head = `<dl class="ph-sums"><div><dt>${px('cash')}</dt><dd>${money(me.money)}</dd></div><div><dt>${px('wealth')}</dt><dd>${money(netWorth(s, c, seat))}</dd></div><div><dt>${px('properties')}</dt><dd>${owned.length}</dd></div></dl>${v.hand}${v.secret}`;
  if (!owned.length) return `${head}<p class="ph-empty">${px('noStreets')}</p>`;
  const groups = board.groups
    .map((g) => ({ id: g.id, name: groupName(g.id), color: g.color, list: streets(c, g.id) as Space[] }))
    .concat([
      { id: 'station', name: px('stops'), color: '#7b6a5c', list: board.spaces.filter((x) => x.type === 'station') },
      { id: 'utility', name: px('services'), color: '#7b6a5c', list: board.spaces.filter((x) => x.type === 'utility') },
    ])
    .map((g) => ({ ...g, mine: g.list.filter((x) => s.ownership[x.id]?.owner === seat).length }))
    .filter((g) => g.mine)
    .sort((a, b) => b.mine / b.list.length - a.mine / a.list.length);
  return `${head}<p class="ph-idle">${manage ? px('openHint') : px('notNow')}</p>${groups.map((g) => {
    const street = g.id !== 'station' && g.id !== 'utility';
    const full = street && ownsWholeGroup(s, c, seat, g.id);
    const step = full ? groupStep(s, c, g.id) : [];
    const stepCost = step.reduce((n, id) => n + heroBuildCost(s, seat, streets(c, g.id).find((x) => x.id === id)!.housePrice), 0);
    const stepOk = manage && step.length > 1 && me.money >= stepCost && legal(s, c, { type: 'build', spaceId: step[0] });
    return `<section class="ph-group ${full ? 'full' : ''}" style="--g:${g.color};--gi:${inkOn(g.color)}">
      <h3><span>${street ? `<span class="gsym" aria-hidden="true">${groupSymbol(g.id)}</span>` : ''}${E(g.name)}</span><small>${full ? px('full') : px('of', { n: g.mine, total: g.list.length })}</small></h3>
      <ul>${g.list.map((sp) => streetRow(s, sp, seat, manage, full, v)).join('')}</ul>
      ${full && step.length > 1 ? `<div class="actions">${act('buildGroup', `${toolIcon('house')} ${px('all')} (${money(stepCost)})`, '', `data-group="${g.id}" aria-label="${E(tx('group', { amount: money(stepCost) }))}" ${stepOk ? '' : 'disabled'}`)}</div>` : ''}
      ${full && s.rules?.landmarks && !s.landmarks?.[g.id] && manage ? `<p class="ph-idle">${t('landmark.title')}: ${money(landmarkPrice(c, g.id))}</p>` : ''}
    </section>`;
  }).join('')}`;
}

function streetRow(s: GameState, sp: Space, seat: number, manage: boolean, full: boolean, v: PhoneView): string {
  const own = s.ownership[sp.id];
  const name = E(spaceName(sp.id));
  if (own?.owner !== seat) {
    const other = own ? s.players[own.owner] : null;
    return `<li class="missing"><button type="button" class="ph-open" data-space="${sp.id}"><b>${name}</b><small>${px('missing')}: ${other ? px('isOf', { name: E(other.name) }) : px('isFree')}</small></button>${
      other && v.canTrade && tradeableSpaces(s, other.id).includes(sp.id) ? `<div class="actions">${act('openTrade', px('ask'), '', `data-to="${other.id}" data-ask="${sp.id}" aria-label="${E(`${px('ask')} ${spaceName(sp.id)}`)}"`)}</div>` : ''}</li>`;
  }
  const c = ctx();
  const n = own.houses;
  const rent = own.mortgaged ? px('mortgaged') : sp.type === 'utility' ? firstRent(sp) : px('rent', { amount: money(computeRent(s, c, sp.id, 7)) });
  let buttons = '';
  if (manage && own.mortgaged && 'mortgage' in sp) {
    const cost = unmortgageCost(sp.mortgage);
    buttons = act('unmortgage', `${px('redeem')}<small>${money(cost)}</small>`, '', `data-space="${sp.id}" ${s.players[seat].money < cost ? 'disabled' : ''}`);
  } else if (manage && full && sp.type === 'property') {
    const cost = heroBuildCost(s, seat, sp.housePrice);
    if (n > 0) buttons += act('sell', `${px('sell')}<small>+${money(sp.housePrice / 2)}</small>`, '', `data-space="${sp.id}" aria-label="${E(tx('remove', { name: spaceName(sp.id), amount: money(sp.housePrice / 2) }))}" ${legal(s, c, { type: 'sell', spaceId: sp.id }) ? '' : 'disabled'}`);
    if (n < HOTEL) buttons += act('build', `${n === HOTEL - 1 ? px('addHotel') : px('add')}<small>${money(cost)}</small>`, 'ph-plus', `data-space="${sp.id}" aria-label="${E(tx('add', { name: spaceName(sp.id), amount: money(cost) }))}" ${legal(s, c, { type: 'build', spaceId: sp.id }) ? '' : 'disabled'}`);
  }
  const pips = n ? `<span class="ph-pips" aria-hidden="true">${n >= HOTEL ? '<i class="hotel"></i>' : '<i></i>'.repeat(n)}</span>` : '';
  return `<li class="${own.mortgaged ? 'mort' : ''}"><button type="button" class="ph-open" data-space="${sp.id}"><b>${name}</b><small>${rent}${n ? `, ${housesLabel(n)}` : ''}</small>${pips}</button>${buttons ? `<div class="actions">${buttons}</div>` : ''}</li>`;
}

// ---------- scambio ----------
function tradeHtml(s: GameState, v: PhoneView): string {
  const d = v.draft;
  if (!d) return `<p class="ph-empty">${px(s.players.some((o) => o.id !== v.seat && !o.bankrupt) ? 'tradeWait' : 'tradeNone')}</p>`;
  const me = s.players[d.counter && s.trade ? s.trade.to : s.current];
  const other = s.players[d.to];
  const side = (owner: number, k: 'give' | 'get') => {
    const p = s.players[owner];
    const draft = d[k];
    const list = tradeableSpaces(s, owner).map((id) => board.spaces.find((x) => x.id === id)!).sort((a, b) => board.spaces.indexOf(a) - board.spaces.indexOf(b));
    const left = [...(draft.shares ?? [])];
    const shares = s.rules?.shares ? board.groups.flatMap((g) => sharesOf(s, g.id).filter((h) => h === owner).map(() => g.id)) : [];
    return `<fieldset class="ph-side ${k}"><legend>${k === 'get' ? px('tradeGet') : px('tradeGive')}</legend>
      <div class="ph-money"><label for="ph-${k}">${px('tradeMoney')}</label>
        <button type="button" data-step="-10" aria-label="${px('tradeLess')}">−</button>
        <input id="ph-${k}" type="number" inputmode="numeric" min="0" max="${Math.max(p.money, 0)}" step="10" value="${draft.money}" data-trade="${k}-money">
        <button type="button" data-step="10" aria-label="${px('tradeMore')}">+</button></div>
      ${list.length ? `<div class="ph-picks">${list.map((sp) => `<label style="--g:${groupColor(sp) ?? '#7b6a5c'}"><input type="checkbox" data-trade="${k}-space" value="${sp.id}" ${draft.spaces.includes(sp.id) ? 'checked' : ''}><span>${E(spaceName(sp.id))}${s.ownership[sp.id].mortgaged ? ` <small>(${px('mortgaged')})</small>` : ''}</span></label>`).join('')}</div>` : `<p class="ph-idle">${px('tradeEmpty')}</p>`}
      ${p.jailCards.length ? `<div class="ph-money"><label for="ph-${k}-jail">${px('jailCards', { n: p.jailCards.length })}</label><input id="ph-${k}-jail" type="number" inputmode="numeric" min="0" max="${p.jailCards.length}" value="${draft.jailCards ?? 0}" data-trade="${k}-jail"></div>` : ''}
      ${shares.length ? `<div class="ph-picks">${shares.map((g) => {
        const i = left.indexOf(g);
        if (i >= 0) left.splice(i, 1);
        return `<label style="--g:${board.groups.find((x) => x.id === g)?.color}"><input type="checkbox" data-trade="${k}-share" value="${g}" ${i >= 0 ? 'checked' : ''}><span>${px('shares')}: ${E(groupName(g))}</span></label>`;
      }).join('')}</div>` : ''}
    </fieldset>`;
  };
  return `<form class="ph-trade" id="trade-form">
    ${d.counter ? `<p class="ph-idle">${t('trade.counterHint')}</p>` : `<fieldset class="ph-who"><legend>${px('tradeWho')}</legend>${s.players.filter((o) => o.id !== me.id && !o.bankrupt).map((o) => `<label style="--c:${playerColor(o)}"><input type="radio" name="ph-to" data-trade="to" value="${o.id}" ${o.id === d.to ? 'checked' : ''}>${playerBadge(s, o.id)}<span>${E(o.name)}</span></label>`).join('')}</fieldset>
      <button type="button" class="ph-row" data-action="fairTrade">${toolIcon('help')}<span>${px('fair')}</span></button>`}
    ${side(other.id, 'get')}
    ${side(me.id, 'give')}
    <div class="ph-verdict" data-trade-summary aria-live="polite">${tradeSummaryHtml(s, { from: me.id, to: d.to, give: d.give, get: d.get })}</div>
    <details class="ph-more" data-panel="ph-trade-tools"><summary>${px('tools')}</summary><div class="ph-tools-list">
      ${d.counter ? '' : `<button type="button" data-action="compareTrades">${t('studio.compare')}</button><section data-options aria-live="polite"></section>`}
      <button type="button" data-action="saveDraft">${t('studio.draft')}</button><button type="button" data-action="restoreDraft">${t('studio.restore')}</button></div></details>
    <footer class="ph-foot"><p class="trade-recap" data-trade-recap aria-live="polite">${tradeRecapHtml(d)}</p>
      ${v.error ? `<p class="error" role="alert">${E(v.error)}</p>` : ''}
      <div class="actions ph-acts"><button class="primary" type="submit">${px(d.counter ? 'sendCounter' : 'send')}</button><button type="button" data-action="closeTrade">${t('btn.cancel')}</button></div></footer>
  </form>`;
}

// ---------- menu ----------
function menuHtml(s: GameState, v: PhoneView): string {
  const row = (action: string, icon: ToolIconName, label: string, value = '', attrs = '') => `<button type="button" class="ph-row" data-action="${action}" ${attrs}>${toolIcon(icon)}<span>${label}</span>${value ? `<b>${value}</b>` : ''}</button>`;
  const pick = (label: string, items: string) => `<div class="ph-seg" role="group" aria-label="${label}">${items}</div>`;
  const opt = (action: string, on: boolean, label: string) => `<button type="button" ${on ? '' : `data-action="${action}"`} aria-pressed="${on}">${label}</button>`;
  const w = v.view;
  const events = renderEvents(s);
  return `${events ? `<h3>${px('events')}</h3>${events}` : ''}
    <h3>${px('view')}</h3>
    ${w.webgl ? pick(px('view'), opt('toggleView', w.three, px('solid')) + opt('toggleView', !w.three, px('flat'))) : ''}
    ${w.three ? pick(px('camera'), opt('camera', w.follow, px('follow')) + opt('camera', !w.follow, px('whole'))) + row('sky', w.sky as ToolIconName, px('sky'), t(`sky.${w.sky}` as MsgKey)) + row('cinema', 'cinema', px('cinema')) + (w.photo ? row('lakePhoto', 'collection', px('photo')) : '') : ''}
    <h3>${px('speed')}</h3>
    ${pick(px('speed'), SPEEDS.map((x) => `<button type="button" data-action="speed" data-speed="${x.id}" aria-pressed="${x.id === w.speed}">${t(`speed.${x.id}` as MsgKey)}</button>`).join(''))}
    <h3>${px('sound')}</h3>
    ${row('toggleSfx', w.sfx ? 'sound' : 'muted', px('effects'), px(w.sfx ? 'on' : 'off'), `aria-pressed="${w.sfx}"`)}
    ${row('toggleMusic', 'music', px('music'), px(w.music ? 'on' : 'off'), `aria-pressed="${w.music}"`)}
    <h3>${px('game')}</h3>
    ${row('openOverview', 'chart', px('compare'))}${row('atlas', 'overview', px('atlas'))}${row('settings', 'settings', px('settings'))}
    ${v.style}${v.menu}`;
}

// Più e meno accanto ai soldi dello scambio.
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('.ph-money [data-step]');
  const input = b?.parentElement!.querySelector('input');
  if (!b || !input) return;
  input.value = String(Math.max(0, Math.min(Number(input.max), (Number(input.value) || 0) + Number(b.dataset.step))));
  input.dispatchEvent(new Event('change', { bubbles: true }));
});
