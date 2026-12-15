// Aiuti durante la partita per chi gioca su questo schermo:
// - gli avvisi di pericolo (un avversario sta per chiudere un quartiere, affitti alti in arrivo);
// - il consiglio del banchiere: la mossa che sceglierebbe un computer difficile, con il perché.
// Funzioni pure (niente DOM): main.ts mette il risultato nel pannello del turno.
import {
  actingPlayer,
  chooseBotAction,
  explainBotAction,
  heroBuyPrice,
  rentExposure,
  rivalThreats,
  type Action,
  type BotProfile,
  type GameContext,
  type GameState,
  type TradeSide,
} from '../engine';
import { t, type Message, type MsgKey, type Params } from '../i18n';

// Quanti avvisi al massimo insieme: devono restare una riga o due, non un elenco.
export const MAX_ALERTS = 2;
// Sotto questa cifra gli affitti attesi non meritano un avviso.
export const MIN_EXPECTED_RENT = 50;
// Il banchiere ragiona come un computer difficile ed equilibrato.
export const BANKER: BotProfile = { level: 'difficile', style: 'equilibrato' };

function cash(ctx: GameContext, n: number): string {
  return `${ctx.board.currency.symbol} ${Math.round(n)}`;
}

// Fasi in cui gli avvisi servono: prima del lancio, davanti a una via in vendita e a fine turno.
const ALERT_PHASES = new Set(['roll', 'buy', 'endTurn']);

// Avvisi di pericolo per il giocatore "me" (al massimo MAX_ALERTS, il più importante per primo).
export function dangerAlerts(state: GameState, ctx: GameContext, me: number): Message[] {
  const p = state.players[me];
  if (!p || p.bankrupt || !ALERT_PHASES.has(state.phase) || state.trade) return [];
  const out: Message[] = [];
  // 1. un avversario sta per chiudere un quartiere: conta di più quello che renderebbe di più
  const threats = rivalThreats(state, ctx, me)
    .filter((th) => th.holder === null || th.holder === me)
    .sort((a, b) => b.rentAtStake - a.rentAtStake);
  const th = threats[0];
  if (th) {
    const params: Params = { name: state.players[th.player].name, group: th.group, space: th.spaceId };
    out.push({ k: th.holder === me ? 'alert.youHold' : 'alert.closing', p: params });
  }
  // 2. affitti in arrivo nei prossimi 3 turni rispetto ai contanti
  const risk = rentExposure(state, ctx, me);
  if (risk.max > p.money && p.money >= 0) out.push({ k: 'alert.rentMax', p: { amount: cash(ctx, risk.max), cash: cash(ctx, p.money) } });
  else if (risk.expected >= MIN_EXPECTED_RENT && risk.expected > p.money / 2) out.push({ k: 'alert.rentExpected', p: { amount: cash(ctx, risk.expected) } });
  return out.slice(0, MAX_ALERTS);
}

export interface Advice {
  // la mossa consigliata, da fare con un tocco
  action: Action;
  // cosa fare, in una frase
  what: Message;
  // perché, in una o due frasi
  why: Message[];
}

// Lo stesso stato, ma con il posto di chi deve muovere giocato dal banchiere.
function asBanker(state: GameState, seat: number): GameState {
  return { ...state, players: state.players.map((p, i) => (i === seat ? { ...p, isBot: true, bot: { ...BANKER } } : p)) };
}

function sideText(ctx: GameContext, side: TradeSide, none: string): string {
  const names = side.spaces.map((id) => ctx.board.spaces.find((s) => s.id === id)?.name ?? id);
  if (side.money) names.push(cash(ctx, side.money));
  if (side.jailCards) names.push(side.jailCards === 1 ? t('player.jailCards.one') : t('player.jailCards.other', { n: side.jailCards }));
  return names.length ? names.join(', ') : none;
}

function currentSpace(state: GameState, ctx: GameContext): string {
  return ctx.board.spaces[state.players[state.current].position]?.id ?? '';
}

// Cosa fare, in parole.
function whatText(state: GameState, ctx: GameContext, a: Action, none: string): Message {
  const seat = actingPlayer(state);
  const me = state.players[seat];
  switch (a.type) {
    case 'roll':
      return { k: me.inJail ? 'advice.stayJail' : 'advice.roll' };
    case 'buy': {
      const space = currentSpace(state, ctx);
      const sp = ctx.board.spaces.find((x) => x.id === space);
      const price = sp && 'price' in sp ? heroBuyPrice(state, state.current, sp.price) : 0;
      return { k: 'advice.buy', p: { space, amount: cash(ctx, price) } };
    }
    case 'decline':
      return { k: 'advice.decline', p: { space: currentSpace(state, ctx) } };
    case 'build':
    case 'sell':
    case 'mortgage':
    case 'unmortgage':
      return { k: `advice.${a.type}` as MsgKey, p: { space: a.spaceId } };
    case 'chooseMortgage':
      return { k: a.redeem ? 'advice.redeemNow' : 'advice.keepMortgaged', p: { space: a.spaceId } };
    case 'bid':
    case 'secretBid':
    case 'takeLoan':
    case 'repayLoan':
      return { k: `advice.${a.type}` as MsgKey, p: { amount: cash(ctx, a.amount) } };
    case 'buyShare':
    case 'sellShare':
    case 'buildLandmark':
    case 'sellLandmark':
      return { k: `advice.${a.type}` as MsgKey, p: { group: a.group } };
    case 'chooseCard':
      return { k: 'advice.chooseCard', p: { choice: `${state.pendingCard}#${a.option}` } };
    case 'proposeTrade':
      return {
        k: 'advice.proposeTrade',
        p: { name: state.players[a.offer.to].name, give: sideText(ctx, a.offer.give, none), get: sideText(ctx, a.offer.get, none) },
      };
    case 'counterTrade':
      return { k: 'advice.counterTrade', p: { give: sideText(ctx, a.offer.give, none), get: sideText(ctx, a.offer.get, none) } };
    default:
      return { k: `advice.${a.type}` as MsgKey };
  }
}

// Perché: le motivazioni del motore, altrimenti una spiegazione semplice per il tipo di mossa.
function whyText(state: GameState, ctx: GameContext, a: Action): Message[] {
  const seat = actingPlayer(state);
  const out: Message[] = [];
  for (const r of explainBotAction(state, a, ctx)) {
    const other = r.other !== undefined ? state.players[r.other]?.name ?? '' : '';
    switch (r.code) {
      case 'completesGroup':
        out.push({ k: 'why.completesGroup', p: { group: r.group ?? '' } });
        break;
      case 'blocksRival':
        out.push({ k: 'why.blocksRival', p: { name: other } });
        break;
      case 'protectsCash':
        out.push({ k: 'why.protectsCash' });
        break;
      case 'buildPlan':
        out.push({ k: 'why.buildPlan' });
        break;
      case 'helpsTeammate':
        out.push({ k: 'why.helpsTeammate', p: { name: other } });
        break;
      case 'tradeProposed':
        if (r.group) out.push({ k: 'why.tradeGroup', p: { group: r.group } });
        break;
    }
  }
  if (out.length) return out.slice(0, 2);
  const me = state.players[seat];
  switch (a.type) {
    case 'buy':
      return [{ k: 'why.buy', p: { cash: cash(ctx, me.money) } }];
    case 'decline':
      return [{ k: 'why.decline' }];
    case 'payJailFine':
    case 'useJailCard':
      return [{ k: 'why.leaveJail' }];
    case 'roll':
      return [{ k: me.inJail ? 'why.stayJail' : 'why.roll' }];
    case 'endTurn':
      return [{ k: 'why.endTurn' }];
    case 'bid':
    case 'secretBid':
      return [{ k: 'why.bid' }];
    case 'pass':
      return [{ k: 'why.pass' }];
    case 'acceptTrade':
      return [{ k: 'why.acceptTrade' }];
    case 'rejectTrade':
      return [{ k: 'why.rejectTrade' }];
    case 'counterTrade':
      return [{ k: 'why.counterTrade' }];
    case 'mortgage':
    case 'sell':
    case 'takeLoan':
      return [{ k: 'why.raiseMoney' }];
    case 'bankrupt':
      return [{ k: 'why.bankrupt' }];
    default:
      return [];
  }
}

// Il consiglio per chi deve muovere adesso (null a partita finita).
// "none" è la parola per un lato vuoto dello scambio, nella lingua di chi legge.
export function bankerAdvice(state: GameState, ctx: GameContext, none = '—'): Advice | null {
  if (state.phase === 'gameOver') return null;
  const seat = actingPlayer(state);
  if (!state.players[seat] || state.players[seat].bankrupt) return null;
  let action: Action;
  try {
    action = chooseBotAction(asBanker(state, seat), ctx);
  } catch {
    return null;
  }
  return { action, what: whatText(state, ctx, action, none), why: whyText(state, ctx, action) };
}

// ---------- "Dove ho perso": a fine partita ----------

export interface Lesson {
  // indice della mossa nel registro (lo stato prima è states[move])
  move: number;
  round: number;
  // quanto pesa, per scegliere le più importanti
  score: number;
  // "choice": cosa hai fatto e cosa avrebbe fatto il banchiere; "rent": l'affitto più caro pagato
  kind: 'choice' | 'rent';
  did?: Message;
  better?: Message;
  rent?: Message;
  why: Message[];
}

// Quante lezioni al massimo.
export const MAX_LESSONS = 3;
// Sotto questo affitto il "colpo più duro" non si dice.
export const HARD_RENT = 200;

// Scelte che contano: comprare o no, gli scambi, le aste lasciate.
const DECISIONS = new Set(['buy', 'decline', 'acceptTrade', 'rejectTrade', 'pass']);

function priceAt(ctx: GameContext, spaceId: string | undefined): number {
  const sp = spaceId ? ctx.board.spaces.find((s) => s.id === spaceId) : undefined;
  return sp && 'price' in sp ? sp.price : 0;
}

// Le mosse di "seat" che il banchiere avrebbe fatto diversamente, più l'affitto più caro pagato.
// "states" e "actions" vengono dal registro (replayStates): states[i] è lo stato prima di actions[i].
export function matchLessons(states: readonly GameState[], actions: readonly Action[], ctx: GameContext, seat: number, none = '—'): Lesson[] {
  const out: Lesson[] = [];
  let hardest: Lesson | null = null;
  const name = states[0]?.players[seat]?.name;
  for (let i = 0; i < actions.length && i + 1 < states.length; i++) {
    const before = states[i];
    const did = actions[i];
    // l'affitto più caro pagato da questo giocatore
    const after = states[i + 1];
    for (const line of after.log.slice(before.log.length)) {
      if (typeof line !== 'object' || line.k !== 'log.rent' || line.p?.name !== name) continue;
      const amount = Number(line.p?.amount ?? 0);
      if (amount >= HARD_RENT && (!hardest || amount > hardest.score)) {
        const space = ctx.board.spaces[after.players[seat].position]?.id ?? '';
        hardest = { move: i, round: before.round, score: amount, kind: 'rent', rent: { k: 'lesson.rent', p: { amount: cash(ctx, amount), owner: String(line.p?.owner ?? ''), space } }, why: [] };
      }
    }
    if (actingPlayer(before) !== seat || before.players[seat]?.isBot || !DECISIONS.has(did.type)) continue;
    let better: Action;
    try {
      better = chooseBotAction(asBanker(before, seat), ctx);
    } catch {
      continue;
    }
    if (better.type === did.type) continue;
    // all'asta conta solo chi ha lasciato perdere quando il banchiere avrebbe rilanciato
    if (did.type === 'pass' && better.type !== 'bid' && better.type !== 'secretBid') continue;
    const why = whyText(before, ctx, better);
    const spaceId = did.type === 'pass' ? before.auction?.spaceId : ctx.board.spaces[before.players[before.current].position]?.id;
    const closes = why.some((w) => w.k === 'why.completesGroup' || w.k === 'why.blocksRival' || w.k === 'why.tradeGroup');
    const base = did.type === 'acceptTrade' || did.type === 'rejectTrade' ? 300 : priceAt(ctx, spaceId);
    out.push({
      move: i,
      round: before.round,
      score: base * (closes ? 2 : 1),
      kind: 'choice',
      did: whatText(before, ctx, did, none),
      better: whatText(before, ctx, better, none),
      why,
    });
  }
  const picked = out.sort((a, b) => b.score - a.score || a.move - b.move).slice(0, hardest ? MAX_LESSONS - 1 : MAX_LESSONS);
  if (hardest) picked.push(hardest);
  return picked.sort((a, b) => a.move - b.move);
}
