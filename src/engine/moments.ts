// Soldi che cambiano e momenti forti di una mossa (parte pura): li usano gli avvisi dell'interfaccia
// (src/ui/moments.ts li riesporta) e le battute della mossa (beats.ts), così le due strade danno
// sempre gli stessi numeri e gli stessi momenti.
import { HOTEL, ownsWholeGroup } from './rules';
import type { GameContext, GameState } from './state';
import type { Message } from '../i18n';

export interface MoneyChange {
  seat: number;
  delta: number;
}

// Di quanto sono cambiati i soldi di ciascuno.
export function moneyChanges(prev: GameState, next: GameState): MoneyChange[] {
  return next.players.flatMap((p, i) => {
    const before = prev.players[i]?.money;
    return before === undefined || before === p.money ? [] : [{ seat: i, delta: p.money - before }];
  });
}

export interface Moment {
  icon: string;
  msg: Message;
  seat: number;
}

// I momenti da festeggiare (o da compatire): quartiere completato, palazzo, bancarotta.
export function bigMoments(prev: GameState, next: GameState, ctx: GameContext): Moment[] {
  const out: Moment[] = [];
  for (const g of ctx.board.groups) {
    for (const p of next.players) {
      if (p.bankrupt || !ownsWholeGroup(next, ctx, p.id, g.id) || ownsWholeGroup(prev, ctx, p.id, g.id)) continue;
      out.push({ icon: '🏘️', seat: p.id, msg: { k: 'moment.group', p: { name: p.name, group: g.id } } });
    }
  }
  for (const [id, own] of Object.entries(next.ownership)) {
    if (own.houses === HOTEL && (prev.ownership[id]?.houses ?? 0) < HOTEL) {
      out.push({ icon: '🏢', seat: own.owner, msg: { k: 'moment.hotel', p: { name: next.players[own.owner].name, space: id } } });
    }
  }
  for (const p of next.players) {
    if (p.bankrupt && !prev.players[p.id]?.bankrupt) out.push({ icon: '💥', seat: p.id, msg: { k: 'moment.bankrupt', p: { name: p.name } } });
  }
  return out;
}
