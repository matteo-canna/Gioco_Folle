// Mosse di chi tiene la partita (il "giocatore uno"), caricate a parte (vedi seatHooks.ts):
// - editPlayer: cambia nome, personaggio, persona o computer (e livello) di un posto;
// - removePlayer: toglie un giocatore. Case, quote ed edifici speciali tornano alla banca, le
//   proprietà tornano libere da comprare, i soldi spariscono e le carte "esci gratis" tornano nei
//   mazzi. Se resta in gioco una sola persona (o squadra) la partita finisce.
// Sono mosse come le altre: finiscono nel registro, così annulla, rivedi e salvataggi restano giusti.
import { installSeatRules, type SeatAction, type SeatTools } from './seatHooks';
import { netWorth, RuleError, teamName } from './rules';
import { findCard, gameCards } from './cards';
import type { Appearance, BotProfile, GameContext, GameState } from './state';

export const SEAT_NAME_MAX = 16;
const LEVELS = ['facile', 'normale', 'difficile'];
const STYLES = ['equilibrato', 'costruttore', 'collezionista', 'prudente', 'mercante'];

function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, SEAT_NAME_MAX) : '';
}

function validLook(a: unknown): a is Appearance {
  const x = a as Appearance;
  return !!x && typeof x === 'object' && typeof x.character === 'string' && /^#[0-9a-f]{6}$/i.test(String(x.color));
}

function validBot(b: unknown): b is BotProfile {
  const x = b as BotProfile;
  return !!x && typeof x === 'object' && LEVELS.includes(x.level) && STYLES.includes(x.style);
}

function edit(state: GameState, a: Extract<SeatAction, { type: 'editPlayer' }>, t: SeatTools): void {
  const p = state.players[a.playerId];
  if (!p || p.bankrupt) throw new RuleError('err.otherPlayer');
  if (a.name !== undefined) {
    const name = cleanName(a.name);
    if (!name) throw new RuleError('err.notNow');
    if (name !== p.name) {
      t.log(state, 'log.renamed', { old: p.name, name });
      p.name = name;
    }
  }
  if (a.appearance !== undefined) {
    if (!validLook(a.appearance)) throw new RuleError('err.notNow');
    p.appearance = structuredClone(a.appearance);
  }
  if (a.bot !== undefined && !validBot(a.bot)) throw new RuleError('err.notNow');
  if (a.isBot !== undefined && !!a.isBot !== p.isBot) {
    p.isBot = !!a.isBot;
    t.log(state, p.isBot ? 'log.seatComputer' : 'log.seatPerson', { name: p.name });
  }
  if (p.isBot) p.bot = a.bot ? { ...a.bot } : (p.bot ?? { level: 'normale', style: 'equilibrato' });
  else delete p.bot;
}

function remove(state: GameState, id: number, ctx: GameContext, t: SeatTools): void {
  const p = state.players[id];
  if (!p || p.bankrupt) throw new RuleError('err.otherPlayer');
  // a metà di un'asta, di una scelta su una carta o di un'ipoteca ricevuta si aspetta che finisca
  // (oppure si fa giocare il computer al suo posto, che decide subito)
  const a = state.auction;
  if (state.phase === 'auction' && a && (a.bidders.includes(id) || a.highestBidder === id)) throw new RuleError('err.seatBusy');
  if (state.phase === 'cardChoice' && state.current === id) throw new RuleError('err.seatBusy');
  if (state.pendingMortgages?.some((m) => m.playerId === id)) throw new RuleError('err.seatBusy');
  if (state.trade && (state.trade.from === id || state.trade.to === id)) state.trade = null;
  if (state.creditor === id) state.creditor = null;
  for (const [spaceId, own] of Object.entries(state.ownership)) if (own.owner === id) delete state.ownership[spaceId];
  for (const [group, holders] of Object.entries(state.shares ?? {})) state.shares![group] = holders.filter((h) => h !== id);
  for (const [group, lm] of Object.entries(state.landmarks ?? {})) if (lm.owner === id) delete state.landmarks![group];
  for (const cardId of p.jailCards) {
    const card = findCard(gameCards(ctx), cardId);
    if (card) (state.decks[card.deck] ??= []).push(card.id);
  }
  p.jailCards = [];
  delete p.loan;
  p.money = 0;
  p.inJail = false;
  p.bankrupt = true;
  p.left = true;
  t.stat(state, id).bankruptRound = state.round;
  if (state.banker === id) state.banker = null;
  t.log(state, 'log.playerLeft', { name: p.name });
  const alive = state.players.filter((pl) => !pl.bankrupt);
  const sides = new Set(alive.map((pl) => (state.rules?.teams ? pl.team : pl.id)));
  if (sides.size <= 1 && alive.length) {
    const best = alive.reduce((x, y) => (netWorth(state, ctx, y.id) > netWorth(state, ctx, x.id) ? y : x));
    state.winner = best.id;
    state.phase = 'gameOver';
    state.auction = null;
    t.recordHistory(state, ctx);
    t.log(state, state.rules?.teams ? 'log.teamWins' : 'log.wins', { name: state.rules?.teams ? teamName(state, best.id) : best.name });
    return;
  }
  if (state.current === id) {
    state.pendingCard = null;
    t.nextPlayer(state, ctx);
  }
}

installSeatRules({
  apply(state, action, ctx, tools) {
    if (action.type === 'editPlayer') edit(state, action, tools);
    else remove(state, action.playerId, ctx, tools);
  },
});
