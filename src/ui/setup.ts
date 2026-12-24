import { styleCard } from './styleCard';
import { ensureCityRules } from '../engine';
import { travelBook } from './campaignView';
import { specializationTree } from './journal';
import { playStyle } from '../progression/playStyle';
import { specViews, suggestedPath } from '../progression/specializations';
import { careerPanel } from './careerPanel';
import { toolIcon } from './mapTools';
// Schermata iniziale: chi gioca, personaggi, regole della casa e classifica tra amici.
import { BOARDS, DEFAULT_BOARD, board, currentBoard, setBoard } from '../data';
import { savedBoards } from './boardStore';
import { BANKER_TIP, EVENING_MINUTES, roundsForMinutes, SECRET_GOAL_BONUS, BOT_LEVELS, BOT_STYLES, PRESETS, SCENARIOS, SHARE_CUT, SHARES_PER_GROUP, WHEEL_EVERY, estimatedMinutes, type BotStyle, DEMO_MAX_PLAYERS, DEMO_ROUNDS, DEMO_SEAT_BONUS, MAX_PLAYERS, MIN_PLAYERS, QUICK_START_PROPERTIES, QUICK_START_TWO_PLAYERS, SEAT_BONUS, demoRules, seatBonusFor, type GameRules, type PlayerSetup } from '../engine';
import { reportUrl } from './report';
import { DESKTOP } from './platform';
import { FILE_EXT, MAX_SLOTS, OLD_FILE_EXT, type Slot } from './slots';
import { escapeHtml } from './view';
import { renderIntro } from './intro';
import { buildLabel } from './build';
import { renderLeaderboard } from './summary';
import { closeSeason, loadLeague, renderLeague, saveLeague } from './league';
import { addMyRules, loadMyRules, MAX_MY_RULES, MY_RULES_NAME_MAX, removeMyRules, saveMyRules } from './myRules';
import { colorName, characterDef, characterImg } from './characters';
import { boardTitle, getLang, t, tn, type MsgKey } from '../i18n';
import { KEYS, loadFriends, loadLeaderboard, loadProgress, ownerName, parseProgress, readPref, saveLeaderboard, savePreset, saveProgress, saveProgressFor, writePref } from './prefs';
import { ACHIEVEMENTS, achievementText, achievementTitle, EXTRA_COLORS, titleLabel, unlockedTitles } from './achievements';
import { downloadProfile, parseProfileFile, mergeProgress, profileRows, OLD_PROFILE_EXT, PROFILE_EXT } from './profile';
import { DAILY_ROUNDS, dailyPlayers, dailySeed, dailyText, dayId, parseDaily } from './daily';
import { loadSettings, openSettings } from './settings';
import { backgroundHtml } from './setupBackground';
import { audio } from './audio';
import { clearTournament, loadTournament, tournamentStandings } from './tournament';
import splashHeroArt from '../assets/images/rosso.jpg';
import { BOARD_THUMB } from './boardArt';

// posti nella schermata iniziale: i primi 4 si vedono subito, gli altri con "Aggiungi giocatore"
// (oltre l'8° solo nella modalità demo)
const SEATS = Array.from({ length: DEMO_MAX_PLAYERS }, (_, i) => i);
export const SEATS_SHOWN = 4;

// Cosa ha scelto chi prepara la partita.
export interface SetupChoice {
  players: PlayerSetup[];
  rules: Partial<GameRules>;
  tipsOn: boolean;
  // seme fissato (partita del giorno) e giorno a cui appartiene
  seed?: number;
  daily?: string;
  // tabellone scelto (id in src/data/boards.ts)
  boardId?: string;
}

import { avatarHtml, closePicker, initPicker, openPicker, pickerDialogHtml, setupLooks } from './lookPicker';
export { setupLooks };

// I tabelloni da scegliere: quelli del gioco (con illustrazione) e quelli fatti con l'editor in questo browser.
function boardListHtml(checked = currentBoard()): string {
  const builtin = BOARDS.map((b) => ({
    id: b.id,
    title: t(`board.${b.id}` as MsgKey),
    text: t(`boardText.${b.id}` as MsgKey),
    art: BOARD_THUMB[b.id] ?? '',
  }));
  const mine = savedBoards().map((b) => ({
    id: b.id,
    title: escapeHtml(boardTitle(b.id, b.data)),
    text: t('boardText.custom', { spaces: b.data.spaces.length, groups: b.data.groups.length }),
    art: '',
  }));
  return [...builtin, ...mine]
    .map(
      (b) => `<label class="preset board-card">
        <input type="radio" name="board" value="${b.id}" ${b.id === checked ? 'checked' : ''}>
        <span class="board-card-inner">
          <span class="board-art ${b.art ? '' : 'board-art-custom'}" aria-hidden="true">${
            b.art
              ? `<img src="${b.art}" alt="" loading="lazy" decoding="async">`
              : `<span class="board-art-glyph">${toolIcon('overview')}</span>`
          }<span class="board-art-check">✓</span></span>
          <span class="board-copy"><strong>${b.title}</strong><small>${b.text}</small></span>
        </span>
      </label>`,
    )
    .join('');
}

// Dopo l'editor (o un link): l'elenco dei tabelloni si riscrive, il resto della schermata resta.
export function refreshBoards(checked = currentBoard()): void {
  const list = document.querySelector<HTMLElement>('#setup-form .boards .preset-list');
  if (list) list.innerHTML = boardListHtml(checked);
  const props = document.querySelector<HTMLElement>('#setup-form [data-board-props]');
  if (props) props.textContent = String(propertyCount());
}

function chooseBoard(id: string): void {
  setBoard(id);
  writePref(KEYS.board, currentBoard());
  refreshBoards();
  // lo sfondo mostra il tabellone scelto
  const bg = document.querySelector('.setup-bg');
  if (bg) bg.outerHTML = backgroundHtml(loadSettings().background);
}

function propertyCount(): number {
  return board.spaces.filter((sp) => sp.type === 'property').length;
}


// Titolo su una targa come quella dei giochi da tavolo: le lettere entrano una alla volta
// (solo decorazione: il testo vero è nascosto per i lettori di schermo).
function titlePlate(text: string): string {
  let k = 0;
  return `<span class="title-plate" aria-hidden="true">${[...text]
    .map((ch) => (ch === ' ' ? '<span class="gap"> </span>' : `<span style="--i:${k++}">${escapeHtml(ch)}</span>`))
    .join('')}</span>`;
}

// Fila dei colori dei quartieri, usata in alto nella finestra della pedina.
function groupsStrip(): string {
  const n = board.groups.length;
  return `linear-gradient(90deg, ${board.groups.map((g, i) => `${g.color} ${((i * 100) / n).toFixed(2)}% ${(((i + 1) * 100) / n).toFixed(2)}%`).join(', ')})`;
}

// Pedina del posto i: tocco grande e rotondo (con la matita) che apre la finestra di scelta.
function lookButton(i: number, name: string): string {
  const look = setupLooks[i];
  const def = characterDef(look.character);
  return `<button type="button" class="look-btn" data-look="${i}" style="--c:${look.color}" aria-haspopup="dialog"
    title="${t('look.choose')}" aria-label="${escapeHtml(t('look.seatLabel', { player: name, name: def.label, color: colorName(look.color) }))}"><span class="look-btn-emoji" aria-hidden="true" data-piece="${def.id}">${characterImg(def.id)}</span><span class="look-btn-edit" aria-hidden="true">${toolIcon('pencil')}</span></button>`;
}

// Nome mostrato del posto i: quello scritto o quello proposto.
function seatName(i: number): string {
  const input = document.querySelector<HTMLInputElement>(`#setup-form input[name=p${i}]`);
  return input?.value.trim() || t('setup.playerN', { n: i + 1 });
}

// Aggiorna pedina e colore di un posto senza ridisegnare la riga (il focus resta dov'è).
function refreshSeat(i: number): void {
  const row = document.querySelectorAll<HTMLElement>('#setup-form .setup-row')[i];
  if (!row) return;
  const look = setupLooks[i];
  const def = characterDef(look.character);
  row.style.setProperty('--c', look.color);
  const btn = row.querySelector<HTMLElement>('.look-btn')!;
  btn.style.setProperty('--c', look.color);
  btn.setAttribute('aria-label', t('look.seatLabel', { player: seatName(i), name: def.label, color: colorName(look.color) }));
  const emoji = btn.querySelector<HTMLElement>('.look-btn-emoji')!;
  if (emoji.dataset.piece !== def.id) {
    emoji.dataset.piece = def.id;
    emoji.innerHTML = characterImg(def.id);
    // saltello della pedina appena cambiata (la classe si toglie e si rimette per ripartire)
    btn.classList.remove('bump');
    void btn.offsetWidth;
    btn.classList.add('bump');
  }
}

// Partite salvate con un nome e file da importare.
export interface SlotsOffer {
  list: Slot[];
  onLoad: (id: string) => void;
  onExport: (id: string) => void;
  onDelete: (id: string) => void;
  // false se il file non è una partita di Gioco Folle!, 'future' se viene da una versione più nuova
  onImport: (file: File) => Promise<boolean | 'future'>;
}

function slotsHtml(list: Slot[]): string {
  const items = list
    .map(
      (sl) => `<li class="slot">
        <div class="slot-info"><strong>${escapeHtml(sl.name)}</strong>
          <small>${escapeHtml(sl.summary)} · ${new Date(sl.date).toLocaleString(getLang() === 'it' ? 'it-IT' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div>
        <div class="slot-buttons">
          <button type="button" data-slot-load="${sl.id}">${toolIcon('normale')} ${t('slots.play')}</button>
          <button type="button" data-slot-export="${sl.id}" aria-label="${t('slots.export', { name: escapeHtml(sl.name) })}">⬇️</button>
          <button type="button" data-slot-delete="${sl.id}" aria-label="${t('slots.delete', { name: escapeHtml(sl.name) })}">${toolIcon('bin')}</button>
        </div>
      </li>`,
    )
    .join('');
  return `<h2 id="slots-title">${toolIcon('save')} ${t('slots.title')}${list.length ? ` <small>(${t('slots.count', { n: list.length, max: MAX_SLOTS })})</small>` : ''}</h2>
    ${list.length ? `<ul class="slot-list">${items}</ul>` : `<p class="hint">${t('slots.empty')}</p>`}
    <label class="import-file">${toolIcon('save')} ${t('slots.import', { ext: FILE_EXT })}<input type="file" accept="${FILE_EXT},${OLD_FILE_EXT},.json,application/json" data-import></label>
    <p class="slot-msg" role="status" aria-live="polite"></p>`;
}

// Partita salvata da proporre in cima alla schermata.
export interface ResumeOffer {
  summary: string;
  onContinue: () => void;
}

// Gioco online: creare un tavolo o entrare con un codice.
export interface OnlineOffer {
  onCreate: () => void;
  // false se il codice non è valido
  onJoin: (code: string) => boolean;
}

export interface ExtraModesOffer {
  onStage?: (id:string,name:string)=>void;
  onScenario: (scenarioId: string, humanName: string) => void;
  onStartTournament: (players: PlayerSetup[], rules: Partial<GameRules>) => void;
  onResumeTournament: () => void;
}

function onlineHtml(): string {
  return `<section class="card online-card" aria-labelledby="online-title">
        <h2 id="online-title">${toolIcon('online')} ${t('setup.onlineTitle')}</h2>
        <p>${t('setup.onlineText')}</p>
        <div class="online-buttons">
          <button type="button" class="primary" data-online-create>${t('setup.createTable')}</button>
          <form class="online-join" data-online-join>
            <label for="online-code">${t('setup.haveCode')}</label>
            <div class="slot-row">
              <input id="online-code" name="code" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234">
              <button type="submit">${t('setup.join')}</button>
            </div>
          </form>
        </div>
        <p class="error" role="alert" data-online-error hidden>${t('setup.badCode')}</p>
      </section>`;
}

// Obiettivo scelto nel menu → regole.
// Le regole salvate da chi gioca, come tipi di partita in più (con il pulsante per eliminarle).
function myRulesHtml(): string {
  return loadMyRules()
    .map(
      (r, i) => `<label class="preset mine"><input type="radio" name="preset" value="mine:${i}"><span><strong>${escapeHtml(r.name)}</strong></span>
        <button type="button" class="link mine-delete" data-myrules-delete="${i}" aria-label="${escapeHtml(t('myrules.delete', { name: r.name }))}">${toolIcon('close')}</button></label>`,
    )
    .join('');
}

function goalRules(goal: string): Partial<GameRules> {
  const worth = /worth(\d+)/.exec(goal)?.[1];
  const groups = /groups(\d)/.exec(goal)?.[1];
  return { goalWorth: worth ? Number(worth) : null, goalGroups: groups ? Number(groups) : null, goalSide: goal === 'side' };
}

function goalValue(r: Partial<GameRules>): string {
  if (r.goalSide) return 'side';
  return `${r.goalGroups ? `groups${r.goalGroups}` : ''}${r.goalWorth ? `worth${r.goalWorth}` : ''}`;
}

// Riquadro della partita del giorno: stessa partita per tutti, con il risultato di oggi se c'è già.
export function renderDaily(): string {
  const day = dayId();
  const done = parseDaily(readPref(KEYS.daily));
  const mine = done && done.day === day ? done : null;
  return `<section class="daily-card">
      <h2>${toolIcon('calendar')} ${t('daily.title')} · ${new Date(`${day}T12:00:00`).toLocaleDateString(getLang(), { day: 'numeric', month: 'long' })}</h2>
      <p>${t('daily.text')}</p>
      ${mine ? `<p class="daily-result">${t('daily.yours', { place: mine.place, players: mine.players, amount: `${board.currency.symbol} ${mine.worth}` })}</p>` : ''}
      <div class="daily-buttons">
        <button type="button" class="primary" data-daily-play>${mine ? t('daily.again') : t('daily.play')}</button>
        ${mine ? `<button type="button" data-daily-copy>${t('daily.copy')}</button>` : ''}
      </div>
      <p class="hint" data-daily-msg hidden></p>
    </section>`;
}

// Pannello dei traguardi: quelli raggiunti, quelli da raggiungere e il titolo da indossare.
// "who" sceglie il profilo da guardare: '' = chi possiede il dispositivo, altrimenti un amico.
export function renderGoals(who = ''): string {
  const friends = loadFriends();
  const friend = who ? friends[who] : undefined;
  const p = friend ? friend.progress : loadProgress();
  const friendKeys = Object.keys(friends).sort((a, b) => friends[a].name.localeCompare(friends[b].name));
  const picker = friendKeys.length
    ? `<label class="hold profile-who">${t('profile.who')}
        <select data-profile-who>
          <option value="">${escapeHtml(ownerName() ?? t('profile.me'))}</option>
          ${friendKeys.map((k) => `<option value="${escapeHtml(k)}" ${friend && k === who ? 'selected' : ''}>${escapeHtml(friends[k].name)}</option>`).join('')}
        </select>
      </label>`
    : '';
  const have = new Set(p.unlocked);
  const rows = ACHIEVEMENTS.map((a) => {
    const done = have.has(a.id);
    const prize = a.unlock.kind === 'color' ? t('goals.prizeColor', { name: colorName(EXTRA_COLORS[a.unlock.id]) }) : t('goals.prizeTitle', { name: titleLabel(a.unlock.id) });
    return `<li class="goal ${done ? 'done' : ''}"><span class="goal-icon">${toolIcon(done ? 'trophy' : 'lock')}</span>
      <div><strong>${escapeHtml(achievementTitle(a.id))}</strong><br><small>${escapeHtml(achievementText(a.id))} · ${escapeHtml(prize)}</small></div></li>`;
  }).join('');
  const titles = unlockedTitles(p.unlocked);
  const chooser = titles.length
    ? `<label class="hold">${t('goals.title')}
        <select data-title data-who="${friend ? escapeHtml(who) : ''}">
          <option value="">${t('goals.noTitle')}</option>
          ${titles.map((id) => `<option value="${id}" ${id === p.title ? 'selected' : ''}>${escapeHtml(titleLabel(id))}</option>`).join('')}
        </select>
      </label>`
    : `<p class="hint">${t('goals.none')}</p>`;
  const stats = profileRows(p.profile, (n) => `${board.currency.symbol} ${n}`)
    .map((r) => `<li><span>${escapeHtml(r.label)}</span><strong>${escapeHtml(r.value)}</strong></li>`)
    .join('');
  const historyRows = (p.profile.history ?? [])
    .map((h) => {
      const res = h.won ? `${toolIcon('trophy')} ${t('profile.won')}` : t('profile.lost', { place: h.place });
      return `<li>${escapeHtml(t('profile.historyRow', { date: h.date, board: boardTitle(h.board), result: res, rounds: h.rounds, worth: `${board.currency.symbol} ${h.worth}` }))}</li>`;
    })
    .join('');
  const h2hEntries = Object.values(p.profile.headToHead ?? {}).sort((a, b) => b.games - a.games || b.lastDate.localeCompare(a.lastDate));
  const h2hRows = h2hEntries
    .map((h) => {
      const streak = h.streak > 0 ? t('h2h.streakWin', { n: h.streak }) : h.streak < 0 ? t('h2h.streakLoss', { n: -h.streak }) : t('h2h.streakNone');
      return `<li><strong>${escapeHtml(h.name)}</strong> · ${escapeHtml(
        t('h2h.row', {
          games: h.games,
          wins: h.wins,
          losses: h.losses,
          paid: `${board.currency.symbol} ${h.rentPaid}`,
          received: `${board.currency.symbol} ${h.rentReceived}`,
          trades: h.trades,
          streak,
        }),
      )}</li>`;
    })
    .join('');
  return `<details class="goals">
      <summary>${toolIcon('trophy')} ${t('goals.title2', { done: have.size, all: ACHIEVEMENTS.length })}</summary>
      <h4>${t('profile.title')} · ${have.size}/${ACHIEVEMENTS.length}</h4>
      ${picker}
      ${careerPanel(p.profile.career)}
      <details class="travel"><summary>${t('spec.title')}</summary>${specializationTree(specViews(p.profile.specs), suggestedPath(playStyle(p.profile.style)))}</details>
      ${styleCard(p.profile.style, p.profile.career, board.currency.symbol)}
      <button type="button" data-cup>${toolIcon('trophy')} ${t('tools.preview')}</button>
      <progress class="trophy-progress"  aria-label="${t('profile.title')}" max="${ACHIEVEMENTS.length}" value="${have.size}"></progress>
      <ul class="profile-stats">${stats}</ul>
      ${friend ? `<p class="hint">${t('profile.friendHint')}</p>` : `<div class="profile-buttons">
        <button type="button" data-profile-export>${t('profile.export')}</button>
        ${DESKTOP ? '' : `<button type="button" data-profile-transfer>${toolIcon('phone')} ${t('transfer.title')}</button>`}
        <label class="file-label">${t('profile.import')}<input type="file" accept="${PROFILE_EXT},${OLD_PROFILE_EXT},application/json" data-profile-import hidden></label>
      </div>
      <p class="hint">${t('profile.hint')}</p>`}
      <p class="profile-msg" data-profile-msg hidden></p>
      <h4>${toolIcon('trade')} ${t('h2h.title')}</h4>
      ${h2hRows ? `<ul class="profile-history">${h2hRows}</ul>` : `<p class="hint">${t('h2h.empty')}</p>`}
      <h4>${toolIcon('card')} ${t('profile.history')}</h4>
      ${historyRows ? `<ul class="profile-history">${historyRows}</ul>` : `<p class="hint">${t('profile.historyEmpty')}</p>`}
      ${chooser}
      <ul class="goal-list">${rows}</ul>
    </details>`;
}

function renderScenariosCard(): string {
  const items = SCENARIOS.map(
    (sc) => `<li class="scenario-item">
      <div><strong>${t(`scenario.${sc.id}` as MsgKey)}</strong><br><small>${t(`scenarioText.${sc.id}` as MsgKey)}</small></div>
      <button type="button" data-scenario="${sc.id}">${t('scenarios.play')}</button>
    </li>`,
  ).join('');
  return `<section class="card scenarios-card" aria-labelledby="scenarios-title">
    <h2 id="scenarios-title">${toolIcon('normale')} ${t('scenarios.title')}</h2>
    <p>${t('scenarios.intro')}</p>
    <ul class="scenario-list">${items}</ul>
  </section>`;
}

function renderTournamentCard(): string {
  const tour = loadTournament();
  const active = tour && !tour.completed;
  const rows = tour
    ? `<ol class="tournament-mini">${tournamentStandings(tour)
        .map((r) => `<li><span>${r.isBot ? toolIcon('bot') + ' ' : ''}${escapeHtml(r.name)}</span><strong>${t('tournament.points', { n: r.points })}</strong></li>`)
        .join('')}</ol>`
    : '';
  return `<section class="card tournament-card" aria-labelledby="tournament-title">
    <h2 id="tournament-title">${toolIcon('trophy')} ${t('tournament.title')}</h2>
    <p>${t('tournament.intro')}</p>
    ${rows}
    <div class="daily-buttons">
      ${
        active
          ? `<button type="button" class="primary" data-tournament-resume>${t('tournament.resume', { stage: tour.stage + 1, total: tour.boards.length })}</button>
             <button type="button" data-tournament-reset>${t('tournament.reset')}</button>`
          : `<button type="button" class="primary" data-tournament-start>${t('tournament.start')}</button>
             ${tour ? `<button type="button" data-tournament-reset>${t('tournament.reset')}</button>` : ''}`
      }
    </div>
  </section>`;
}

// Schede in fondo alla schermata iniziale: altri modi di giocare, campionato e traguardi, il gioco.
const SETUP_TABS = ['modes', 'friends', 'about'] as const;
type SetupTab = (typeof SETUP_TABS)[number];
const TAB_ICONS = { modes: 'dice', friends: 'trophy', about: 'help' } as const;
// null: tutte chiuse. Sul telefono si parte così, perché la pagina non diventi lunghissima.
let setupTab: SetupTab | null = null;
const narrowPage = () => window.matchMedia('(max-width: 700px)').matches;

export function renderSetup(
  app: HTMLElement,
  tipsOn: boolean,
  onStart: (choice: SetupChoice) => void,
  resume?: ResumeOffer,
  slots?: SlotsOffer,
  online?: OnlineOffer,
  extraModes?: ExtraModesOffer,
): void {
  if (!setupTab && !narrowPage()) setupTab = 'modes';
  closePicker();
  const money = board.currency.symbol;
  // Ordine della pagina: 1) la partita da preparare (con il riepilogo e il pulsante sempre a portata),
  // 2) gli altri modi di giocare, 3) le informazioni sul gioco e i traguardi.
  app.innerHTML = `
    ${backgroundHtml(loadSettings().background)}
    <main class="setup" style="--groups-strip:${groupsStrip()}">
      <header class="brand brand-hero">
        <div class="brand-hero-media" aria-hidden="true">
          <img class="brand-hero-art" src="${splashHeroArt}" alt="" decoding="async" fetchpriority="high">
          <div class="brand-hero-scrim"></div>
        </div>
        <span class="brand-version" title="${escapeHtml(t('footer.version', { v: buildLabel() }))}">v${escapeHtml(buildLabel())}</span>
        <div class="brand-hero-content">
          <h1><span class="visually-hidden">Gioco Folle!</span>${titlePlate('Gioco')}${titlePlate('Folle!')}</h1>
          <p class="tagline">${t(DESKTOP ? 'setup.taglineDesktop' : 'setup.tagline', { min: MIN_PLAYERS, max: MAX_PLAYERS })}</p>
        </div>
      </header>
      <nav class="cover-nav" aria-label="Gioco Folle!">
        <button type="button" class="primary" data-cover="play">${toolIcon('dice')}${t('cover.play')}</button>
        <button type="button" data-cover="phone">${toolIcon('phone')}${t('cover.phone')}</button>
        ${online ? `<button type="button" data-cover="online">${toolIcon('online')}${t('cover.online')}</button>` : ''}
        ${extraModes?.onStage ? `<button type="button" data-cover="campaign">${toolIcon('flag')}${t('cover.campaign')}</button>` : ''}
        <button type="button" data-cover="career">${toolIcon('career')}${t('cover.career')}</button>
        <button type="button" data-cover="settings">${toolIcon('settings')}${t('settings.title')}</button>
      </nav>
      ${resume ? `<section class="card resume" aria-labelledby="resume-title">
        <div class="account-bar" data-account-bar></div>
        <h2 id="resume-title">${t('setup.resumeTitle')}</h2>
        ${resume.summary}
        <div class="resume-buttons">
          <button type="button" class="primary" data-resume>${toolIcon('normale')} ${t('setup.continue')}</button>
          <button type="button" data-new-game>${t('btn.newGame')}</button>
        </div>
      </section>` : ''}
      <form id="setup-form" class="setup-form" ${resume ? 'hidden' : ''}>
        <div class="setup-steps">
          <nav class="step-links" aria-label="${t('setup.gameType')}">
            <button type="button" data-jump="who-title">${toolIcon('pawn')} ${t('setup.whoPlays')}</button>
            <button type="button" data-jump="board-title">${toolIcon('overview')} ${t('setup.board')}</button>
            <button type="button" data-jump="type-title">${toolIcon('normale')} ${t('setup.gameType')}</button>
            <button type="button" data-jump="rules-title">${toolIcon('settings')} ${t('rules.title')}</button>
          </nav>
          <section class="card step" aria-labelledby="who-title">
            <div class="form-head">
              <h2 id="who-title"><span class="step-n" aria-hidden="true">1</span>${t('setup.whoPlays')}</h2>
              <p>${t('setup.whoPlaysHint')}</p>
            </div>
            <div class="seat-list">
            ${SEATS.map((i) => {
              const name = i === 0 ? (ownerName() ?? t('setup.playerN', { n: 1 })) : i === 1 ? 'Computer' : t('setup.playerN', { n: i + 1 });
              return `<div class="setup-row" style="--c:${setupLooks[i].color}" ${i >= SEATS_SHOWN ? 'hidden' : ''}>${lookButton(i, name)}
                <div class="seat-fields">
                  <input name="p${i}" maxlength="16" aria-label="${t('setup.nameLabel', { n: i + 1 })}" placeholder="${t('setup.playerN', { n: i + 1 })}${i >= 2 ? ` ${t('setup.optional')}` : ''}" ${i < 2 ? `value="${name}"` : ''}>
                  <div class="seat-meta">
                    <select name="t${i}" aria-label="${t('setup.controlLabel', { n: i + 1 })}">
                      <option value="human" ${i === 0 ? 'selected' : ''}>${t('setup.person')}</option>
                      ${BOT_LEVELS.map((l) => `<option value="${l.id}" ${i > 0 && l.id === 'normale' ? 'selected' : ''}>${t(`setup.computer.${l.id}` as MsgKey)}</option>`).join('')}
                    </select>
                    <button type="button" class="seat-remove" data-remove-seat="${i}" aria-label="${t('setup.removeSeat', { n: i + 1 })}">${toolIcon('close')}</button>
                  </div>
                </div></div>`;
            }).join('')}
            </div>
            <button type="button" class="add-seat" data-add-seat>${toolIcon('plus')} ${t('setup.addSeat')} <small>(${t('setup.upTo', { n: `<span data-seat-max>${MAX_PLAYERS}</span>` })})</small></button>
            <p class="hint" data-demo-hint hidden>${t('setup.demoMax', { n: MAX_PLAYERS })}</p>
          </section>
          <section class="card step" aria-labelledby="board-title">
            <h2 id="board-title"><span class="step-n" aria-hidden="true">2</span>${t('setup.board')}</h2>
            <fieldset class="presets boards">
              <legend class="visually-hidden">${t('setup.board')}</legend>
              <div class="preset-list" role="radiogroup">${boardListHtml()}</div>
            </fieldset>
            <button type="button" data-gallery hidden>${toolIcon('cube')} ${t('tools.preview')}</button>
            <button type="button" class="link" data-board-editor>${toolIcon('pencil')} ${t('editor.open')}</button>
          </section>
          <section class="card step" aria-labelledby="type-title">
            <h2 id="type-title"><span class="step-n" aria-hidden="true">3</span>${t('setup.gameType')}</h2>
            <fieldset class="presets types">
              <legend class="visually-hidden">${t('setup.gameType')}</legend>
              <div class="preset-list" role="radiogroup">
                ${PRESETS.map((p, i) => `<label class="preset"><input type="radio" name="preset" value="${p.id}" ${i === 0 ? 'checked' : ''}><span><strong>${t(`preset.${p.id}` as MsgKey)}</strong><small data-minutes="${p.id}"></small></span></label>`).join('')}
                <label class="preset"><input type="radio" name="preset" value="custom"><span><strong>${t('preset.custom')}</strong></span></label>
                ${myRulesHtml()}
              </div>
              <p class="preset-text" data-preset-text aria-live="polite"></p>
              <label class="evening" data-evening hidden>${t('setup.evening')}
                <select name="evening">${EVENING_MINUTES.map((m) => `<option value="${m}" ${m === 60 ? 'selected' : ''}>${t('setup.eveningMinutes', { n: m })}</option>`).join('')}</select>
              </label>
              <div class="my-rules-save">
                <button type="button" class="link" data-compare-rules hidden>${t('studio.compare')}</button>
                <div data-rule-preview></div>
                <button type="button" class="link" data-myrules-open>${toolIcon('save')} ${t('myrules.save')}</button>
                <span class="my-rules-form" data-myrules-form hidden>
                  <input name="myrulesName" maxlength="${MY_RULES_NAME_MAX}" aria-label="${t('myrules.name')}" placeholder="${t('myrules.placeholder')}">
                  <button type="button" data-myrules-save>${t('myrules.confirm')}</button>
                </span>
                <span class="hint" data-myrules-msg role="status"></span>
              </div>
            </fieldset>
            <details class="house-rules">
              <summary id="rules-title">${toolIcon('settings')} ${t('rules.title')}</summary>
              <div class="rules-grid">
              <fieldset class="rules-group"><legend>${t('rulesGroup.money')}</legend><p class="hint">${t('rulesGroup.moneyHint')}</p>
              <label>${t('rules.money')}
                <select name="money">${[1000, 1500, 2000, 2500].map((m) => `<option value="${m}" ${m === board.startingMoney ? 'selected' : ''}>${money} ${m}</option>`).join('')}</select>
              </label>
              <label>${t('lobby.duration')}
                <select name="rounds">
                  <option value="">${t('rules.untilLast')}</option>
                  <option value="15">${t('rules.roundsShort', { n: 15 })}</option>
                  <option value="${DEMO_ROUNDS}">${t('rules.rounds', { n: DEMO_ROUNDS })}</option>
                  <option value="25">${t('rules.rounds', { n: 25 })}</option>
                  <option value="40">${t('rules.rounds', { n: 40 })}</option>
                </select>
              </label>
              <label class="check"><input type="checkbox" name="bonus" checked> ${t('rules.bonus', { amount: `${money} <span data-bonus-amount>${SEAT_BONUS}</span>` })} <small class="hint" data-bonus-city hidden>${t('rules.seatBonusCity')}</small></label>
              <label class="check"><input type="checkbox" name="quick"> ${t('rules.quick', { n: QUICK_START_PROPERTIES, two: QUICK_START_TWO_PLAYERS, total: `<span data-board-props>${propertyCount()}</span>` })}</label>
              <label class="check"><input type="checkbox" name="pot"> ${t('rules.pot')}</label>
              </fieldset>
              <fieldset class="rules-group"><legend>${t('rulesGroup.win')}</legend><p class="hint">${t('rulesGroup.winHint')}</p>
              <label>${t('rules.goal')}
                <select name="goal">
                  <option value="">${t('rules.goalNone')}</option>
                  <option value="worth3000">${t('rules.goalWorth', { amount: `${money} 3000` })}</option>
                  <option value="worth4000">${t('rules.goalWorth', { amount: `${money} 4000` })}</option>
                  <option value="groups2">${t('rules.goalGroups', { n: 2 })}</option>
                  <option value="groups3">${t('rules.goalGroups', { n: 3 })}</option>
                  <option value="groups2worth4000">${t('rules.goalBoth', { n: 2, amount: `${money} 4000` })}</option>
                  <option value="side">${t('rules.goalSide')}</option>
                </select>
              </label>
              <label class="check"><input type="checkbox" name="sprint"> ${toolIcon('dice')} ${t('rules.sprint')}</label>
              </fieldset>
              <fieldset class="rules-group"><legend>${t('rulesGroup.surprises')}</legend><p class="hint">${t('rulesGroup.surprisesHint')}</p>
              <label class="check"><input type="checkbox" name="events"> ${t('rules.events')}</label>
              <label class="check"><input type="checkbox" name="wheel"> ${t('rules.wheel', { n: WHEEL_EVERY })}</label>
              <label class="check"><input type="checkbox" name="buildCards"> ${t('rules.buildCards')}</label>
              <label class="check"><input type="checkbox" name="bigDeck"> ${t('rules.bigDeck')}</label>
              <label class="check"><input type="checkbox" name="secretGoals"> ${t('rules.secretGoals', { amount: `${money} ${SECRET_GOAL_BONUS}` })}</label>
              </fieldset>
              <fieldset class="rules-group"><legend>${t('rulesGroup.deals')}</legend><p class="hint">${t('rulesGroup.dealsHint')}</p>
              <label class="check" data-city-rule><input type="checkbox" name="projects"> ${toolIcon('project')} ${t('town.projects')}</label>
              <label class="check" data-city-rule><input type="checkbox" name="chains"> ${toolIcon('chain')} ${t('town.chains')}</label>
              <label class="check"><input type="checkbox" name="shares"> ${toolIcon('chart')} ${t('rules.shares', { n: SHARES_PER_GROUP, pct: Math.round(SHARE_CUT * 100) })}</label>
              <label class="check"><input type="checkbox" name="landmarks"> ${toolIcon('vault')} ${t('rules.landmarks')}</label>
              <label class="check"><input type="checkbox" name="fastAuctions"> ${toolIcon('istantanea')} ${t('rules.fastAuctions')}</label>
              <label class="check"><input type="checkbox" name="secretAuctions"> ${toolIcon('lock')} ${t('rules.secretAuctions')}</label>
              <label class="check"><input type="checkbox" name="loans"> ${toolIcon('vault')} ${t('rules.loans')}</label>
              <label class="check"><input type="checkbox" name="wealthTax"> ${toolIcon('tax')} ${t('rules.wealthTax')}</label>
              <label class="check"><input type="checkbox" name="mortgageChoice"> ${toolIcon('card')} ${t('rules.mortgageChoice')}</label>
              </fieldset>
              <fieldset class="rules-group"><legend>${t('rulesGroup.special')}</legend><p class="hint">${t('rulesGroup.specialHint')}</p>
              <label class="check"><input type="checkbox" name="heroes"> ${toolIcon('trophy')} ${t('rules.heroes')}</label>
              <label class="check"><input type="checkbox" name="bankerRole"> ${t('rules.bankerRole', { amount: `${money} ${BANKER_TIP}` })}</label>
              <label class="check"><input type="checkbox" name="teams"> ${t('rules.teams')}</label>
              <p class="hint">${t('rules.teamsHint')}</p>
              <label class="check demo-toggle"><input type="checkbox" name="demo">
                <span><strong>${t('setup.demo')}</strong> <span class="badge-demo">${t('setup.experimental')}</span><br>
                <small>${t('setup.demoText', { n: DEMO_MAX_PLAYERS, rounds: DEMO_ROUNDS, bonus: `${money} ${DEMO_SEAT_BONUS}` })}</small></span></label>
              </fieldset>
              <fieldset class="rules-group"><legend>${t('rulesGroup.bots')}</legend><p class="hint">${t('rulesGroup.botsHint')}</p>
              <label>${t('rules.styles')}
                <select name="styles">
                  <option value="mix">${t('rules.stylesMix')}</option>
                  ${BOT_STYLES.map((x) => `<option value="${x.id}">${t('rules.stylesAll', { style: t(`bot.style.${x.id}` as MsgKey).toLowerCase(), text: t(`bot.styleText.${x.id}` as MsgKey) })}</option>`).join('')}
                </select>
              </label>
              <label class="check"><input type="checkbox" name="tips" ${tipsOn ? 'checked' : ''}> ${t('rules.tips')}</label>
              </fieldset>
              </div>
            </details>
          </section>
        </div>
        <div class="setup-sidebar">
          <div class="account-bar" ${resume ? '' : 'data-account-bar'}></div>
          <aside class="setup-summary card" aria-labelledby="summary-title">
            <h2 id="summary-title">${t('setup.summary')}</h2>
            <ul class="summary-seats" data-summary-seats></ul>
            <dl class="summary-lines">
              <div><dt>${t('setup.board')}</dt><dd data-summary-board></dd></div>
              <div><dt>${t('setup.gameType')}</dt><dd data-summary-preset></dd></div>
            </dl>
            <p class="summary-duration" data-duration aria-live="polite"></p>
            <p class="hint" data-quick-note hidden>${toolIcon('istantanea')} ${t('setup.quickNote', { n: QUICK_START_TWO_PLAYERS })}</p>
            <div data-setup-error role="alert"></div>
            <button class="primary" type="submit">${t('setup.start')}</button>
          </aside>
        </div>
      </form>
      <section class="setup-tabs" aria-label="${t('tabs.label')}">
        <div class="tabs" role="tablist" aria-label="${t('tabs.label')}">
          ${SETUP_TABS.map((id) => `<button type="button" role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${id === setupTab}" tabindex="${id === (setupTab ?? SETUP_TABS[0]) ? 0 : -1}" data-tab="${id}">${toolIcon(TAB_ICONS[id])} ${t(`tabs.${id}` as MsgKey)}</button>`).join('')}
        </div>
        <div class="more-modes tab-panel" role="tabpanel" id="panel-modes" aria-labelledby="tab-modes" ${setupTab === 'modes' ? '' : 'hidden'}>
          <h2 id="modes-title" class="visually-hidden">${t('setup.moreModes')}</h2>
          ${extraModes?.onStage ? travelBook()+`<details class="travel" data-practice><summary>${t('book.simulation')} · ${t('book.simulationHint', { n: 12 })}</summary></details>`:''}
          <div class="modes-grid">
            ${online ? onlineHtml() : ''}
            <div id="daily-slot">${renderDaily()}</div>
            ${extraModes ? `<div id="tournament-slot">${renderTournamentCard()}</div>` : ''}
            ${slots ? `<section class="card saved-games" aria-labelledby="slots-title">${slotsHtml(slots.list)}</section>` : ''}
            ${extraModes ? renderScenariosCard() : ''}
          </div>
        </div>
        <div class="about tab-panel" role="tabpanel" id="panel-friends" aria-labelledby="tab-friends" ${setupTab === 'friends' ? '' : 'hidden'}>
          <div class="about-side friends-grid">
            <div id="league-slot">${renderLeague()}</div>
            <div id="leaderboard-slot">${renderLeaderboard(loadLeaderboard())}</div>
            <div id="goals-slot">${renderGoals()}</div>
          </div>
        </div>
        <div class="about tab-panel" role="tabpanel" id="panel-about" aria-labelledby="tab-about" ${setupTab === 'about' ? '' : 'hidden'}>
          <h2 id="about-title" class="visually-hidden">${t('setup.aboutGame')}</h2>
          <div class="setup-info">${renderIntro()}</div>
        </div>
      </section>
      <footer class="credits">
        <p>${t('footer.free')}</p>
        <p>${t('footer.version', { v: buildLabel() })} · <button type="button" class="link" data-credits>${t('footer.credits')}</button> · <button type="button" class="link" data-settings>${toolIcon('settings')} ${t('settings.title')}</button> · <a href="${reportUrl(null, 'iniziale')}" target="_blank" rel="noopener">${t('report.link')}</a></p>
      </footer>
      <dialog class="credits-dialog" aria-labelledby="credits-title">
        <h2 id="credits-title">${t('footer.credits')}</h2>
        <p>${t('credits.intro')}</p>
        <h3>${t('credits.inside')}</h3>
        <ul>
          <li><strong>${t('credits.originalTitle')}</strong>: ${t('credits.original')}</li>
          <li><strong>${t('credits.graphicsTitle')}</strong>: <a href="https://threejs.org" target="_blank" rel="noopener">three.js</a>, ${t('credits.mit')}</li>
          <li><strong>${t('credits.onlineTitle')}</strong>: <a href="https://github.com/dmotz/trystero" target="_blank" rel="noopener">Trystero</a>, ${t('credits.mit')} ${t('credits.online')}</li>
        </ul>
        <p><a href="${import.meta.env.BASE_URL}licenze.txt" target="_blank" rel="noopener">${t('credits.licenses')}</a> · <a href="https://github.com/matteo-canna/Gioco_Folle" target="_blank" rel="noopener">${t('credits.source')}</a></p>
        <form method="dialog"><button class="primary">${t('btn.close')}</button></form>
      </dialog>
      ${pickerDialogHtml()}
    </main>`;
  const tabs = document.querySelector<HTMLElement>('.setup-tabs')!;
  const chooseTab = (id: SetupTab | null, focus = false) => {
    setupTab = id;
    for (const b of tabs.querySelectorAll<HTMLButtonElement>('[role=tab]')) {
      const on = b.dataset.tab === id;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on || (!id && b.dataset.tab === SETUP_TABS[0]) ? 0 : -1;
      if (on && focus) b.focus();
    }
    for (const panel of tabs.querySelectorAll<HTMLElement>('[role=tabpanel]')) panel.hidden = panel.id !== `panel-${id}`;
  };
  document.querySelector('.step-links')!.addEventListener('click', event => {
    const id = (event.target as Element).closest<HTMLElement>('[data-jump]')?.dataset.jump;
    const target = id && document.getElementById(id);
    if (!target) return;
    if (target.parentElement instanceof HTMLDetailsElement) target.parentElement.open = true;
    if (target.tagName === 'H2') target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  });
  // pulsante dell'account e "Chi gioca?" (accountView.ts, caricato a parte)
  void import('./accountView').then((m) => m.mountAccountBar());
  // Un solo percorso per ciascuna azione, anche dopo aver ripreso una partita.
  document.querySelector('.cover-nav')!.addEventListener('click', (event) => {
    const key = (event.target as Element).closest<HTMLElement>('[data-cover]')?.dataset.cover;
    if (!key) return;
    if (key === 'settings' || key === 'phone') {
      document.querySelector<HTMLButtonElement>(key === 'settings' ? '[data-settings]' : '[data-phone-show]')?.click();
      // su telefono e tablet la scheda del QR, già aperta, sta sotto "Chi gioca?"
      if (key === 'phone') document.querySelector('.phone-qr')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (key === 'play') document.querySelector<HTMLButtonElement>('[data-new-game]')?.click();
    else chooseTab(key === 'career' ? 'friends' : 'modes');
    const selector = key === 'play' ? '#who-title' : key === 'campaign' ? 'section.travel h2' :
      key === 'online' ? '#online-title' : '#goals-slot .goals > summary';
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (target.parentElement instanceof HTMLDetailsElement) target.parentElement.open = true;
    if (target.tagName === 'H2') target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  });
  tabs.querySelector('[role=tablist]')!.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    // sul telefono un secondo tocco richiude
    if (b) chooseTab(b.dataset.tab === setupTab && narrowPage() ? null : b.dataset.tab as SetupTab);
  });
  tabs.querySelector('[role=tablist]')!.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
    e.preventDefault();
    const i = Math.max(0, SETUP_TABS.indexOf(setupTab ?? SETUP_TABS[0]));
    const next = k === 'Home' ? 0 : k === 'End' ? SETUP_TABS.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + SETUP_TABS.length) % SETUP_TABS.length;
    chooseTab(SETUP_TABS[next], true);
  });
  document.querySelector('#league-slot')!.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('[data-league-close]')) return;
    saveLeague(closeSeason(loadLeague()).league);
    document.querySelector('#league-slot')!.innerHTML = renderLeague();
  });
  document.querySelector('#leaderboard-slot')!.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('[data-reset-leaderboard]')) return;
    saveLeaderboard([]);
    document.querySelector('#leaderboard-slot')!.innerHTML = '';
  });
  document.querySelector('#daily-slot')!.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    const msg = document.querySelector<HTMLElement>('[data-daily-msg]')!;
    if (el.closest('[data-daily-play]')) {
      const name = form.querySelector<HTMLInputElement>('input[name=p0]')?.value.trim() || t('setup.playerN', { n: 1 });
      const day = dayId();
      closePicker();
      onStart({ players: dailyPlayers(name), rules: { maxRounds: DAILY_ROUNDS }, tipsOn: form.querySelector<HTMLInputElement>('input[name=tips]')?.checked ?? tipsOn, seed: dailySeed(day), daily: day, boardId: DEFAULT_BOARD });
      return;
    }
    if (el.closest('[data-daily-copy]')) {
      const done = parseDaily(readPref(KEYS.daily));
      if (!done) return;
      try {
        await navigator.clipboard.writeText(dailyText(done));
        msg.textContent = t('daily.copied');
      } catch {
        // senza permesso di copiare si mostra il testo, da copiare a mano
        msg.textContent = dailyText(done);
      }
      msg.hidden = false;
    }
  });
  const goalsBox = document.querySelector<HTMLElement>('#goals-slot')!;
  goalsBox.addEventListener('change', async (e) => {
    const target = e.target as HTMLElement;
    const who = target.closest<HTMLSelectElement>('[data-profile-who]');
    if (who) {
      goalsBox.innerHTML = renderGoals(who.value);
      goalsBox.querySelector<HTMLDetailsElement>('.goals')!.open = true;
      goalsBox.querySelector<HTMLSelectElement>('[data-profile-who]')?.focus();
      return;
    }
    const sel = target.closest<HTMLSelectElement>('[data-title]');
    if (sel) {
      const friend = sel.dataset.who ? loadFriends()[sel.dataset.who] : undefined;
      const p = friend ? friend.progress : loadProgress();
      const next = { ...p, title: unlockedTitles(p.unlocked).includes(sel.value) ? sel.value : '' };
      if (friend) saveProgressFor(friend.name, next);
      else saveProgress(next);
      return;
    }
    const file = target.closest<HTMLInputElement>('[data-profile-import]')?.files?.[0];
    if (!file) return;
    const other = parseProfileFile(await file.text(), parseProgress);
    const msg = goalsBox.querySelector<HTMLElement>('[data-profile-msg]')!;
    if (!other) {
      msg.textContent = t('profile.badFile');
      msg.hidden = false;
      return;
    }
    const merged = mergeProgress(loadProgress(), other);
    saveProgress(merged);
    // il pannello si riscrive con i numeri nuovi, e si lascia aperto
    goalsBox.innerHTML = renderGoals();
    const box = goalsBox.querySelector<HTMLDetailsElement>('.goals')!;
    box.open = true;
    const after = box.querySelector<HTMLElement>('[data-profile-msg]')!;
    after.textContent = t('profile.imported', { done: merged.unlocked.length, all: ACHIEVEMENTS.length });
    after.hidden = false;
  });
  goalsBox.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-profile-export]')) downloadProfile(loadProgress());
    // ciclo 3 (L9): il profilo passa a un altro dispositivo con il QR (modulo caricato a parte)
    if ((e.target as HTMLElement).closest('[data-profile-transfer]')) void import('./transferView').then((m) => m.openSendDialog());
  });
  document.querySelector('[data-credits]')!.addEventListener('click', () => document.querySelector<HTMLDialogElement>('.credits-dialog')!.showModal());
  document.querySelector('[data-settings]')!.addEventListener('click', () =>
    openSettings((next) => {
      audio.setVolumes(next.sfxVolume, next.musicVolume);
      // lo sfondo cambia subito, senza ridisegnare il resto
      const bg = document.querySelector('.setup-bg');
      if (bg && !bg.classList.contains(`bg-${next.background}`)) bg.outerHTML = backgroundHtml(next.background);
    }),
  );
  const form = document.querySelector<HTMLFormElement>('#setup-form')!;
  if (extraModes) {
    const training=document.querySelector<HTMLDetailsElement>('[data-practice]');
    if(training)training.ontoggle=async()=>{
      if(!training.open||training.dataset.ready)return;
      training.dataset.ready='1';
      try{
        const [module]=await Promise.all([import('./practice'),ensureCityRules()]);
        if(!training.isConnected)return;
        const template=document.createElement('template');
        template.innerHTML=module.practice();
        const content=template.content.querySelector('details')!;
        content.querySelector('summary')?.remove();
        training.append(...Array.from(content.childNodes));
        training.onclick=e=>{
          const attempt=(e.target as Element).closest<HTMLElement>('[data-attempt],[data-practice-hint]');
          if(attempt)module.tryChoice(attempt);
        };
      }catch{delete training.dataset.ready;training.open=false;}
    };
    document.querySelector('#panel-modes')?.addEventListener('click',async e=>{
      const id=(e.target as Element).closest<HTMLElement>('[data-stage]')?.dataset.stage;
      if(!id)return;
      const name=form.querySelector<HTMLInputElement>('input[name=p0]')?.value.trim()||t('setup.playerN',{n:1});
      closePicker();
      await ensureCityRules();
      if(form.isConnected)extraModes.onStage?.(id,name);
    });
    document.querySelector('.scenarios-card')?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-scenario]');
      if (!btn?.dataset.scenario) return;
      const name = form.querySelector<HTMLInputElement>('input[name=p0]')?.value.trim() || t('setup.playerN', { n: 1 });
      closePicker();
      extraModes.onScenario(btn.dataset.scenario, name);
    });
    const tourSlot = document.querySelector<HTMLElement>('#tournament-slot');
    tourSlot?.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (el.closest('[data-tournament-resume]')) {
        closePicker();
        extraModes.onResumeTournament();
        return;
      }
      if (el.closest('[data-tournament-reset]')) {
        clearTournament();
        tourSlot.innerHTML = renderTournamentCard();
        return;
      }
      if (el.closest('[data-tournament-start]')) {
        const data = new FormData(form);
        const players = SEATS.filter((i) => i < MAX_PLAYERS)
          .map((i) => {
            const kind = String(data.get(`t${i}`) ?? 'human');
            const level = BOT_LEVELS.find((l) => l.id === kind)?.id;
            return { name: String(data.get(`p${i}`) ?? '').trim(), isBot: !!level, appearance: setupLooks[i], ...(level ? { bot: { level, style: 'equilibrato' as BotStyle } } : {}) };
          })
          .filter((p) => p.name);
        if (players.length < MIN_PLAYERS) {
          showError(t('setup.minPlayers', { n: MIN_PLAYERS }));
          return;
        }
        closePicker();
        extraModes.onStartTournament(players, {
          maxRounds: Number(data.get('rounds')) || 20,
          loans: data.get('loans') === 'on',
          wealthTax: data.get('wealthTax') === 'on',
          mortgageChoice: data.get('mortgageChoice') === 'on',
          heroes: data.get('heroes') === 'on',
          secretAuctions: data.get('secretAuctions') === 'on',
          fastAuctions: data.get('fastAuctions') === 'on',
          buildCards: data.get('buildCards') === 'on',
          bigDeck: data.get('bigDeck') === 'on',
          seatBonus: data.get('bonus') === 'on' ? SEAT_BONUS : 0,
        });
      }
    });
  }
  const onlineBox = document.querySelector<HTMLElement>('.online-card');
  if (online && onlineBox) {
    onlineBox.querySelector('[data-online-create]')!.addEventListener('click', () => {
      closePicker();
      online.onCreate();
    });
    onlineBox.querySelector('[data-online-join]')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = String(new FormData(e.target as HTMLFormElement).get('code') ?? '');
      closePicker();
      onlineBox.querySelector<HTMLElement>('[data-online-error]')!.hidden = online.onJoin(code);
    });
  }
  const savedBox = document.querySelector<HTMLElement>('.saved-games');
  if (slots && savedBox) {
    let list = slots.list;
    savedBox.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.slotLoad) slots.onLoad(b.dataset.slotLoad);
      else if (b.dataset.slotExport) slots.onExport(b.dataset.slotExport);
      else if (b.dataset.slotDelete) {
        // eliminare non si annulla: il primo tocco chiede conferma
        if (b.dataset.confirm !== 'yes') {
          b.dataset.confirm = 'yes';
          b.textContent = t('slots.confirmDelete');
          return;
        }
        slots.onDelete(b.dataset.slotDelete);
        list = list.filter((x) => x.id !== b.dataset.slotDelete);
        savedBox.innerHTML = slotsHtml(list);
      }
    });
    savedBox.addEventListener('change', async (e) => {
      const input = e.target as HTMLInputElement;
      if (!input.matches('[data-import]') || !input.files?.[0]) return;
      const res = await slots.onImport(input.files[0]);
      if (res === 'future') savedBox.querySelector('.slot-msg')!.textContent = t('save.future');
      else if (!res) savedBox.querySelector('.slot-msg')!.textContent = t('slots.badFile');
      input.value = '';
    });
  }
  if (resume) {
    const box = document.querySelector<HTMLElement>('.resume')!;
    box.querySelector('[data-resume]')!.addEventListener('click', resume.onContinue);
    box.querySelector('[data-new-game]')!.addEventListener('click', () => {
      // la partita salvata resta finché non se ne inizia un'altra
      box.querySelector('h2')!.textContent = t('setup.savedGame');
      box.querySelector('[data-new-game]')!.remove();
      box.querySelector<HTMLElement>('[data-resume]')!.classList.remove('primary');
      const account = box.querySelector('[data-account-bar]');
      if (account) form.querySelector('.account-bar')?.replaceWith(account);
      form.hidden = false;
      form.querySelector<HTMLInputElement>('input[name=p0]')?.focus();
    });
    (box.querySelector('[data-resume]') as HTMLElement).focus();
  }
  const isDemo = () => form.querySelector<HTMLInputElement>('input[name=demo]')!.checked;
  const visibleSeats = () => [...form.querySelectorAll<HTMLElement>('.setup-row')].flatMap((row, i) => (row.hidden ? [] : [i]));
  // Riepilogo a fianco (in basso sul telefono): chi gioca, tabellone e tipo di partita.
  const syncSummary = () => {
    const seats = visibleSeats().filter((i) => form.querySelector<HTMLInputElement>(`input[name=p${i}]`)!.value.trim());
    const box = form.querySelector<HTMLElement>('[data-summary-seats]')!;
    box.innerHTML = seats
      .map((i) => {
        const bot = form.querySelector<HTMLSelectElement>(`select[name=t${i}]`)!.value !== 'human';
        // toccando un giocatore del riepilogo si sceglie la sua pedina
        return `<li><button type="button" class="summary-seat" data-summary-look="${i}" aria-haspopup="dialog" aria-label="${escapeHtml(t('look.seatLabel', { player: seatName(i), name: characterDef(setupLooks[i].character).label, color: colorName(setupLooks[i].color) }))}">${avatarHtml(setupLooks[i])}<span>${bot ? toolIcon('bot') + ' ' : ''}${escapeHtml(seatName(i))}</span></button></li>`;
      })
      .join('');
    box.setAttribute('aria-label', tn('setup.seats', seats.length));
    const boardInput = form.querySelector<HTMLInputElement>('input[name=board]:checked');
    const city=['lago','alpi','venti'].includes(boardInput?.value??'');
    form.querySelectorAll<HTMLElement>('[data-city-rule]').forEach(label=>{
      label.hidden=!city;
      label.querySelector('input')!.disabled=!city;
    });
    form.querySelector('[data-summary-board]')!.textContent = boardInput?.closest('label')?.querySelector('strong')?.textContent ?? '';
    const preset = form.querySelector<HTMLInputElement>('input[name=preset]:checked');
    form.querySelector('[data-summary-preset]')!.textContent = preset?.closest('label')?.querySelector('strong')?.textContent ?? '';
    const text = preset ? (preset.value === 'custom' ? t('presetText.custom') : preset.value.startsWith('mine:') ? t('myrules.text') : t(`presetText.${preset.value}` as MsgKey)) : '';
    form.querySelector('[data-preset-text]')!.textContent = text;
    form.querySelector<HTMLElement>('[data-evening]')!.hidden = preset?.value !== 'serata';
  };
  initPicker({
    seats: visibleSeats,
    nameOf: seatName,
    onChange: (i) => {
      refreshSeat(i);
      syncSummary();
      // un posto preso da un telefono (phones.ts): il telefono riceve il personaggio nuovo
      form.dispatchEvent(new CustomEvent('seat-look', { bubbles: true, detail: i }));
    },
  });
  // posti visibili e pulsante "Aggiungi giocatore" in base al limite (8, o 12 in demo)
  const syncSeats = () => {
    const max = isDemo() ? DEMO_MAX_PLAYERS : MAX_PLAYERS;
    const rows = [...form.querySelectorAll<HTMLElement>('.setup-row')];
    rows.forEach((row, i) => {
      if (i >= max) row.hidden = true;
    });
    const full = !rows.some((row, i) => i < max && row.hidden);
    form.querySelector<HTMLElement>('[data-add-seat]')!.hidden = full;
    // tutti gli 8 posti in uso: si ricorda che la modalità demo ne aggiunge altri
    form.querySelector<HTMLElement>('[data-demo-hint]')!.hidden = !full || isDemo();
    form.querySelector('[data-seat-max]')!.textContent = String(max);
    syncBonus();
    syncQuick();
    syncSummary();
  };
  // Ciclo 3 (L11): con i progetti il bonus di posto raddoppia (seatBonusFor), la classica non cambia
  function syncBonus(): void {
    const city = form.querySelector<HTMLInputElement>('input[name=projects]')?.checked && !isDemo();
    form.querySelector('[data-bonus-amount]')!.textContent = String(isDemo() ? DEMO_SEAT_BONUS : seatBonusFor({ projects: !!city }, SEAT_BONUS));
    form.querySelector<HTMLElement>('[data-bonus-city]')!.hidden = !city;
  }
  form.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).name === 'projects') syncBonus(); });
  // In due si propone la partita rapida (finché la persona non sceglie da sé)
  const quick = form.querySelector<HTMLInputElement>('input[name=quick]')!;
  let quickTouched = false;
  quick.addEventListener('change', () => (quickTouched = true));
  const syncQuick = () => {
    if (quickTouched) return;
    const named = [...form.querySelectorAll<HTMLInputElement>('.setup-row:not([hidden]) input[name^=p]')].filter((i) => i.value.trim()).length;
    quick.checked = named === 2;
    form.querySelector<HTMLElement>('[data-quick-note]')!.hidden = named !== 2;
    // in due si propone la partita rapida anche tra i tipi di partita
    const preset = form.querySelector<HTMLInputElement>('input[name=preset]:checked')?.value;
    if (preset === 'classica' || preset === 'rapida') form.querySelector<HTMLInputElement>(`input[name=preset][value=${named === 2 ? 'rapida' : 'classica'}]`)!.checked = true;
  };
  syncQuick();
  // Tipo di partita: imposta le regole della casa; cambiandole a mano diventa "Personalizzata"
  const field = <T extends HTMLElement>(name: string) => form.querySelector<T>(`[name=${name}]`)!;
  const applyPreset = (id: string) => {
    if (id.startsWith('mine:')) return applyMine(Number(id.slice(5)));
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    const r = p.rules;
    field<HTMLSelectElement>('rounds').value = r.maxRounds ? String(r.maxRounds) : '';
    field<HTMLInputElement>('quick').checked = !!r.quickStart;
    quickTouched = true;
    field<HTMLInputElement>('sprint').checked = !!r.sprintDie;
    field<HTMLSelectElement>('goal').value = goalValue(r);
    field<HTMLInputElement>('pot').checked = false;
    field<HTMLInputElement>('events').checked = !!r.events;
    field<HTMLInputElement>('wheel').checked = !!r.wheel;
    field<HTMLInputElement>('projects').checked=!!r.projects;
    field<HTMLInputElement>('chains').checked=!!r.chains;
    field<HTMLInputElement>('shares').checked = !!r.shares;
    field<HTMLInputElement>('landmarks').checked = !!r.landmarks;
    field<HTMLInputElement>('buildCards').checked = !!r.buildCards;
    field<HTMLInputElement>('bigDeck').checked = !!r.bigDeck;
    field<HTMLInputElement>('fastAuctions').checked = !!r.fastAuctions;
    field<HTMLInputElement>('loans').checked = !!r.loans;
    field<HTMLInputElement>('wealthTax').checked = !!r.wealthTax;
    field<HTMLInputElement>('mortgageChoice').checked = !!r.mortgageChoice;
    field<HTMLInputElement>('secretAuctions').checked = !!r.secretAuctions;
    field<HTMLInputElement>('heroes').checked = !!r.heroes;
    showDuration();
  };
  // Regole salvate con un nome: rimettono i valori del riquadro così come erano.
  const applyMine = (index: number) => {
    const mine = loadMyRules()[index];
    if (!mine) return;
    for (const [name, v] of Object.entries(mine.fields)) {
      const el = form.querySelector<HTMLInputElement | HTMLSelectElement>(`.rules-grid [name="${name}"]`);
      if (!el) continue;
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = v === true;
      else if (typeof v === 'string' && [...(el as HTMLSelectElement).options].some((o) => o.value === v)) el.value = v;
    }
    quickTouched = true;
    showDuration();
  };
  const ruleFields = () =>
    Object.fromEntries(
      [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.rules-grid input[type=checkbox][name], .rules-grid select[name]')]
        .filter((el) => el.name !== 'demo' && el.name !== 'tips')
        .map((el) => [el.name, el instanceof HTMLInputElement ? el.checked : el.value]),
    );
  const compare=form.querySelector<HTMLButtonElement>('[data-compare-rules]')!;
  const rulePreview=form.querySelector<HTMLElement>('[data-rule-preview]')!;
  compare.hidden=!loadMyRules().length;
  compare.onclick=()=>{
    if(rulePreview.childElementCount){rulePreview.replaceChildren();return;}
    const fields=ruleFields();
    for(const saved of loadMyRules()){
      const card=document.createElement('details');
      const title=document.createElement('summary');
      title.textContent=saved.name;
      card.append(title);
      for(const field of form.querySelectorAll<HTMLInputElement|HTMLSelectElement>('.rules-grid [name]')){
        const key=field.name;
        const value=saved.fields[key];
        if(value===undefined||value===fields[key])continue;
        const format=(v:string|boolean)=>field instanceof HTMLSelectElement ? [...field.options].find(o=>o.value===v)?.textContent??'—' : v?'✓':'×';
        const label=field.closest('label')?.cloneNode(true) as HTMLElement|undefined;
        label?.querySelector('select')?.remove();
        const row=document.createElement('div');
        row.textContent=(label?.textContent?.trim()||key)+' · '+format(fields[key])+' → '+format(value);
        card.append(row);
      }
      if(card.childElementCount===1)card.append(t('studio.same'));
      rulePreview.append(card);
    }
  };
  form.addEventListener('change',()=>rulePreview.replaceChildren());
  const refreshMine = (checkIndex?: number) => {
    compare.hidden=!loadMyRules().length;
    rulePreview.replaceChildren();
    const list = form.querySelector<HTMLElement>('.types .preset-list')!;
    list.querySelectorAll('.preset.mine').forEach((n) => n.remove());
    list.insertAdjacentHTML('beforeend', myRulesHtml());
    if (checkIndex !== undefined) list.querySelector<HTMLInputElement>(`input[value="mine:${checkIndex}"]`)!.checked = true;
    syncSummary();
  };
  const showDuration = () => {
    syncSummary();
    const id = form.querySelector<HTMLInputElement>('input[name=preset]:checked')?.value;
    const p = PRESETS.find((x) => x.id === id);
    const evening = Number(form.querySelector<HTMLSelectElement>('select[name=evening]')!.value);
    const out = form.querySelector<HTMLElement>('[data-duration]')!;
    const rows = [...form.querySelectorAll<HTMLElement>('.setup-row:not([hidden])')];
    const named = rows.filter((r) => r.querySelector<HTMLInputElement>('input[name^=p]')!.value.trim());
    const bots = named.filter((r) => r.querySelector<HTMLSelectElement>('select')!.value !== 'human').length;
    const people = Math.max(1, named.length - bots);
    // la durata accanto a ogni nome: "Rapida", "Breve" e "Sprint" da soli si somigliano troppo
    for (const el of form.querySelectorAll<HTMLElement>('[data-minutes]')) {
      const preset = PRESETS.find((x) => x.id === el.dataset.minutes)!;
      el.textContent = t('preset.minutes', { n: preset.id === 'serata' ? evening : estimatedMinutes(preset, people, bots) });
    }
    if (!p) {
      out.textContent = t('setup.durationCustom');
      return;
    }
    const who = tn('setup.people', people) + (bots ? ` ${t('setup.and')} ${tn('setup.computers', bots)}` : '');
    if (p.id === 'serata') {
      out.textContent = t('setup.eveningRounds', { rounds: roundsForMinutes(evening, people, bots), who });
      return;
    }
    out.textContent = `${t('setup.duration', { rounds: p.rounds, who, minutes: estimatedMinutes(p, people, bots) })}`;
  };
  form.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    // Anche preset e projects iniziano per p. Solo i nomi dei posti cambiano la proposta rapida.
    if (!/^p\d+$/.test(el.name)) return;
    syncQuick();
    showDuration();
    // il nome compare anche nell'etichetta della pedina
    refreshSeat(Number(el.name.slice(1)));
  });
  form.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name === 'board') {
      chooseBoard(el.value);
      syncSummary();
    } else if (el.name === 'preset') applyPreset(el.value);
    else if (el.name === 'evening') showDuration();
    else if (['rounds', 'quick', 'sprint', 'goal', 'pot', 'money', 'buildCards', 'bigDeck', 'fastAuctions', 'loans', 'wealthTax', 'mortgageChoice', 'secretAuctions', 'heroes', 'secretGoals', 'bankerRole'].includes(el.name)) {
      form.querySelector<HTMLInputElement>('input[name=preset][value=custom]')!.checked = true;
      showDuration();
    } else if (el.matches('select[name^=t]')) showDuration();
    else if (el.name === 'demo') {
      // la modalità demo propone la sua durata; togliendola si torna a "fino all'ultimo"
      const rounds = form.querySelector<HTMLSelectElement>('select[name=rounds]')!;
      if (el.checked) rounds.value = String(DEMO_ROUNDS);
      else if (rounds.value === String(DEMO_ROUNDS)) rounds.value = '';
      syncSeats();
    }
  });
  showDuration();
  syncSeats();
  // primo avvio: la guida in tre passi compila il modulo e fa partire la partita
  // chi arriva da un link (tavolo online, tabellone condiviso) ha già uno scopo: niente guida
  // (la guida arriva in un pezzo di codice a parte: serve una volta sola)
  if (!resume && !location.search && !location.hash) {
    void import('./welcome').then(({ applyWelcome, isFirstLaunch, openWelcome }) => {
      if (!isFirstLaunch() || !form.isConnected) return;
      openWelcome(form, (c) => {
        applyWelcome(form, c);
        syncSeats();
        showDuration();
        form.requestSubmit();
      });
    });
  }
  form.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.hasAttribute('data-board-editor')) {
      // l'editor arriva in un pezzo di codice a parte, solo quando serve
      void import('./boardEditor').then((m) => m.openBoardEditor(currentBoard(), (id) => chooseBoard(id ?? currentBoard())));
    } else if (b.dataset.removeSeat) {
      // il giocatore uno toglie un posto: si svuota e, se ne restano almeno due, sparisce
      const i = Number(b.dataset.removeSeat);
      const row = b.closest<HTMLElement>('.setup-row')!;
      // posto di un telefono: il telefono esce dal tavolo (phones.ts)
      if (row.dataset.phone) form.dispatchEvent(new CustomEvent('seat-kick', { bubbles: true, detail: row.dataset.phone }));
      const input = row.querySelector<HTMLInputElement>(`input[name=p${i}]`)!;
      input.value = '';
      const select = row.querySelector<HTMLSelectElement>(`select[name=t${i}]`);
      if (select) select.value = i === 0 ? 'human' : 'normale';
      if (visibleSeats().length > 2) row.hidden = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      refreshSeat(i);
      syncSeats();
      showDuration();
      form.querySelector<HTMLElement>('[data-add-seat]:not([hidden])')?.focus();
    } else if (b.hasAttribute('data-add-seat')) {
      // mostra il prossimo posto nascosto e porta lì il cursore
      const row = form.querySelector<HTMLElement>('.setup-row[hidden]');
      if (row) {
        row.hidden = false;
        row.querySelector('input')?.focus();
      }
      syncSeats();
      showDuration();
    } else if (b.hasAttribute('data-myrules-open')) {
      const box = form.querySelector<HTMLElement>('[data-myrules-form]')!;
      box.hidden = !box.hidden;
      if (!box.hidden) box.querySelector('input')?.focus();
    } else if (b.hasAttribute('data-myrules-save')) {
      const input = form.querySelector<HTMLInputElement>('input[name=myrulesName]')!;
      const msg = form.querySelector<HTMLElement>('[data-myrules-msg]')!;
      const list = loadMyRules();
      const next = addMyRules(list, input.value, ruleFields());
      if (!input.value.trim()) return input.focus();
      if (!next) {
        msg.textContent = t('myrules.full', { n: MAX_MY_RULES });
        return;
      }
      saveMyRules(next);
      refreshMine(next.findIndex((r) => r.name.toLowerCase() === input.value.trim().slice(0, MY_RULES_NAME_MAX).toLowerCase()));
      input.value = '';
      form.querySelector<HTMLElement>('[data-myrules-form]')!.hidden = true;
      msg.textContent = t('myrules.saved');
    } else if (b.dataset.myrulesDelete !== undefined) {
      e.preventDefault();
      const wasChecked = form.querySelector<HTMLInputElement>(`input[value="mine:${b.dataset.myrulesDelete}"]`)?.checked;
      saveMyRules(removeMyRules(loadMyRules(), Number(b.dataset.myrulesDelete)));
      refreshMine();
      if (wasChecked) form.querySelector<HTMLInputElement>('input[name=preset][value=custom]')!.checked = true;
      showDuration();
    } else if (b.dataset.look !== undefined) openPicker(Number(b.dataset.look));
    else if (b.dataset.summaryLook !== undefined) openPicker(Number(b.dataset.summaryLook));
  });
  const showError = (text: string) => {
    form.querySelector('[data-setup-error]')!.innerHTML = `<p class="error">${text}</p>`;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const demo = data.get('demo') === 'on';
    const players = SEATS.filter((i) => i < (demo ? DEMO_MAX_PLAYERS : MAX_PLAYERS))
      .map((i) => {
        const kind = String(data.get(`t${i}`) ?? 'human');
        const level = BOT_LEVELS.find((l) => l.id === kind)?.id;
        return { name: String(data.get(`p${i}`) ?? '').trim(), isBot: !!level, appearance: setupLooks[i], ...(level ? { bot: { level, style: 'equilibrato' as BotStyle } } : {}) };
      })
      .filter((p) => p.name);
    // carattere dei computer: uguale per tutti, o diverso per ciascuno (in ordine sparso)
    const styleChoice = String(data.get('styles') ?? 'mix');
    const mixed = [...BOT_STYLES.map((x) => x.id)].sort(() => Math.random() - 0.5);
    players.filter((p) => p.bot).forEach((p, n) => (p.bot!.style = styleChoice === 'mix' ? mixed[n % mixed.length] : (styleChoice as BotStyle)));
    if (players.length < MIN_PLAYERS) {
      showError(t('setup.minPlayers', { n: MIN_PLAYERS }));
      return;
    }
    if (data.get('teams') === 'on' && (players.length < 4 || players.length % 2 !== 0)) {
      showError(t('rules.teamsHint'));
      return;
    }
    // serata: i giri vengono dal tempo che si ha e da quanti giocano
    const people = players.filter((p) => !p.isBot).length;
    const rounds = data.get('preset') === 'serata' ? roundsForMinutes(Number(data.get('evening')) || 60, people, players.length - people) : Number(data.get('rounds')) || null;
    // il tipo di partita serve ai traguardi ("vinci con tre tipi diversi")
    const presetId = String(data.get('preset') ?? 'custom');
    savePreset(presetId.startsWith('mine:') ? 'custom' : presetId);
    closePicker();
    const projects=data.has('projects'),chains=data.has('chains');
    if(projects||chains||data.has('bigDeck')){
      await ensureCityRules();
      if(!form.isConnected)return;
    }
    onStart({
      players,
      rules: {
        ...(demo ? demoRules() : {}),
        startingMoney: Number(data.get('money')) || board.startingMoney,
        maxRounds: rounds,
        parkPot: data.get('pot') === 'on',
        events: data.get('events') === 'on',
        wheel: data.get('wheel') === 'on',
        ...(projects?{projects:true}:{}),
        ...(chains?{chains:true}:{}),
        shares: data.get('shares') === 'on',
        landmarks: data.get('landmarks') === 'on',
        buildCards: data.get('buildCards') === 'on',
        bigDeck: data.get('bigDeck') === 'on',
        fastAuctions: data.get('fastAuctions') === 'on',
        loans: data.get('loans') === 'on',
        wealthTax: data.get('wealthTax') === 'on',
        mortgageChoice: data.get('mortgageChoice') === 'on',
        secretAuctions: data.get('secretAuctions') === 'on',
        heroes: data.get('heroes') === 'on',
        secretGoals: data.get('secretGoals') === 'on',
        bankerRole: data.get('bankerRole') === 'on',
        // le squadre vogliono un numero pari di giocatori, almeno quattro
        teams: data.get('teams') === 'on' && players.length >= 4 && players.length % 2 === 0,
        quickStart: data.get('quick') === 'on',
        sprintDie: data.get('sprint') === 'on',
        ...goalRules(String(data.get('goal') ?? '')),
        seatBonus: data.get('bonus') === 'on' ? (demo ? DEMO_SEAT_BONUS : seatBonusFor({ projects }, SEAT_BONUS)) : 0,
      },
      tipsOn: data.get('tips') === 'on',
      boardId: String(data.get('board') ?? currentBoard()),
    });
  });
}
