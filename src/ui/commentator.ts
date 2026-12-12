// Il cronista: una frase divertente nei momenti importanti della partita (affitto enorme,
// quartiere completato, sorpasso in testa, bancarotta, finire in Caserma).
// Funzione pura: confronta lo stato prima e dopo una mossa e sceglie al massimo una frase.
import { netWorth, ownsWholeGroup, type GameContext, type GameState } from '../engine';
import type { Message } from '../i18n';

export const CRON_TYPES = ['bankrupt', 'bigRent', 'group', 'overtake', 'jail'] as const;
export type CronType = (typeof CRON_TYPES)[number];
// frasi diverse per ogni tipo di momento
export const CRON_VARIANTS = 3;
// affitto da cui il cronista si sveglia
export const CRON_BIG_RENT = 300;
// i sorpassi dei primi giri non fanno notizia
export const CRON_OVERTAKE_FROM = 4;

function leader(state: GameState, ctx: GameContext): number | null {
  const alive = state.players.filter((p) => !p.bankrupt);
  if (alive.length < 2) return null;
  const worth = alive.map((p) => ({ id: p.id, w: netWorth(state, ctx, p.id) })).sort((a, b) => b.w - a.w);
  // a pari merito nessuno è in testa
  return worth[0].w > worth[1].w ? worth[0].id : null;
}

function freshLines(prev: GameState, next: GameState) {
  const n = (next.eventCount ?? next.log.length) - (prev.eventCount ?? prev.log.length);
  return n > 0 ? next.log.slice(-n) : [];
}

// La frase del cronista per questa mossa, o null. La variante dipende dal numero dell'evento,
// così la stessa partita rigiocata dice le stesse cose.
export function commentary(prev: GameState, next: GameState, ctx: GameContext): Message | null {
  const variant = ((next.eventCount ?? next.log.length) % CRON_VARIANTS) + 1;
  const say = (type: CronType, p: Record<string, string | number>): Message => ({ k: `cron.${type}.${variant}` as Message['k'], p });
  for (const p of next.players) {
    if (p.bankrupt && !prev.players[p.id]?.bankrupt) return say('bankrupt', { name: p.name });
  }
  for (const line of freshLines(prev, next)) {
    if (typeof line === 'object' && line?.k === 'log.rent' && Number(line.p?.amount) >= CRON_BIG_RENT) {
      return say('bigRent', { name: String(line.p?.name), owner: String(line.p?.owner), amount: Number(line.p?.amount) });
    }
  }
  for (const g of ctx.board.groups) {
    for (const p of next.players) {
      if (!p.bankrupt && ownsWholeGroup(next, ctx, p.id, g.id) && !ownsWholeGroup(prev, ctx, p.id, g.id)) return say('group', { name: p.name, group: g.id });
    }
  }
  const jailed = next.players.find((p) => p.inJail && !prev.players[p.id]?.inJail);
  if (jailed) return say('jail', { name: jailed.name });
  // il sorpasso si guarda solo a fine turno, quando i conti sono chiusi
  if (next.round >= CRON_OVERTAKE_FROM && next.current !== prev.current) {
    const before = leader(prev, ctx);
    const after = leader(next, ctx);
    if (before !== null && after !== null && before !== after) return say('overtake', { name: next.players[after].name, other: next.players[before].name });
  }
  return null;
}
