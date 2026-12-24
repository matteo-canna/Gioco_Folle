// Misura riproducibile su semi indipendenti per i caratteri/livelli (A3) e le trattative del computer (A4).
// Uso: npx vite-node scripts/misura-computer.ts -- [partite] [semeCaratteri] [semeLivelli]
import { board, cards } from '../src/data';
import {
  BOT_LEVELS,
  BOT_STYLES,
  applyAction,
  chooseBotAction,
  createGame,
  seededRng,
  type BotProfile,
  type GameContext,
} from '../src/engine';

const args = process.argv.slice(2).filter((a) => a !== '--');
const GAMES = Number(args[0] ?? 600);
const STYLE_SEED_OFFSET = Number(args[1] ?? 200_000);
const LEVEL_SEED_OFFSET = Number(args[2] ?? 50_000);

function rotations<T>(items: T[]): T[][] {
  return items.map((_, r) => items.map((__, i) => items[(i + r) % items.length]));
}

function playAndCount(profiles: BotProfile[], seed: number) {
  const ctx: GameContext = { board, cards, rng: seededRng(seed * 7919 + 13) };
  let s = createGame(profiles.map((bot, i) => ({ name: `P${i + 1}`, isBot: true, bot })), ctx, { maxRounds: 60 }, seed);
  let proposals = 0;
  let accepted = 0;
  let counters = 0;
  let cashOnly = 0;
  let streetPlusCash = 0;
  let twoForOne = 0;
  let reciprocal = 0;
  while (s.phase !== 'gameOver' && s.round <= 150) {
    const a = chooseBotAction(s, ctx);
    if (a.type === 'proposeTrade') {
      proposals++;
      const g = a.offer.give;
      const r = a.offer.get;
      if (g.spaces.length >= 2 && r.spaces.length === 1) twoForOne++;
      else if (g.spaces.length === 0 && g.money > 0 && r.spaces.length > 0) cashOnly++;
      else if (g.spaces.length > 0 && g.money > 0 && r.spaces.length > 0) streetPlusCash++;
      else if (g.spaces.length > 0 && r.spaces.length > 0) reciprocal++;
    } else if (a.type === 'acceptTrade') {
      accepted++;
    } else if (a.type === 'counterTrade') {
      counters++;
    }
    s = applyAction(s, a, ctx);
  }
  return { state: s, proposals, accepted, counters, cashOnly, streetPlusCash, twoForOne, reciprocal };
}

const levels = BOT_LEVELS.map((l) => l.id);
const orders = [levels, [...levels].reverse()].flatMap(rotations);
const levelWins: Record<string, number> = Object.fromEntries(levels.map((l) => [l, 0]));
let levelGames = 0;
for (let g = 0; g < GAMES; g++) {
  const order = orders[g % orders.length];
  const { state: s } = playAndCount(order.map((level) => ({ level, style: 'equilibrato' })), LEVEL_SEED_OFFSET + g);
  if (s.winner === null) continue;
  levelGames++;
  levelWins[order[s.winner]]++;
}

const styles = BOT_STYLES.map((x) => x.id);
const styleOrders = rotations(styles);
const acc: Record<string, { wins: number; bought: number; built: number; trades: number; money: number; n: number }> = Object.fromEntries(
  styles.map((x) => [x, { wins: 0, bought: 0, built: 0, trades: 0, money: 0, n: 0 }]),
);
let totalProposals = 0;
let totalAccepted = 0;
let totalCounters = 0;
let totalCashOnly = 0;
let totalStreetCash = 0;
let totalTwoForOne = 0;
let totalReciprocal = 0;

for (let g = 0; g < GAMES; g++) {
  const order = styleOrders[g % styleOrders.length];
  const res = playAndCount(order.map((style) => ({ level: 'normale', style })), STYLE_SEED_OFFSET + g);
  const s = res.state;
  totalProposals += res.proposals;
  totalAccepted += res.accepted;
  totalCounters += res.counters;
  totalCashOnly += res.cashOnly;
  totalStreetCash += res.streetPlusCash;
  totalTwoForOne += res.twoForOne;
  totalReciprocal += res.reciprocal;
  order.forEach((style, seat) => {
    const a = acc[style];
    a.n++;
    if (s.winner === seat) a.wins++;
    a.bought += s.stats[seat].bought;
    a.built += s.stats[seat].built;
    a.trades += s.stats[seat].trades;
    a.money += s.history?.length ? s.history[Math.min(9, s.history.length - 1)][seat] : 0;
  });
}

console.log(
  JSON.stringify(
    {
      games: GAMES,
      seeds: { levels: `${LEVEL_SEED_OFFSET}..${LEVEL_SEED_OFFSET + GAMES - 1}`, styles: `${STYLE_SEED_OFFSET}..${STYLE_SEED_OFFSET + GAMES - 1}` },
      levels: Object.fromEntries(levels.map((l) => [l, { wins: levelWins[l], pct: Number(((levelWins[l] / levelGames) * 100).toFixed(1)) }])),
      styles: Object.fromEntries(
        styles.map((st) => {
          const a = acc[st];
          return [
            st,
            {
              wins: a.wins,
              pct: Number(((a.wins / a.n) * 100).toFixed(1)),
              bought: Number((a.bought / a.n).toFixed(2)),
              built: Number((a.built / a.n).toFixed(2)),
              trades: Number((a.trades / a.n).toFixed(2)),
              worth10: Math.round(a.money / a.n),
            },
          ];
        }),
      ),
      trades: {
        proposalsPerGame: Number((totalProposals / GAMES).toFixed(2)),
        acceptedPerGame: Number((totalAccepted / GAMES).toFixed(2)),
        acceptRatePct: totalProposals ? Number(((totalAccepted / totalProposals) * 100).toFixed(1)) : 0,
        countersPerGame: Number((totalCounters / GAMES).toFixed(2)),
        byKind: {
          cashOnly: totalCashOnly,
          streetPlusCash: totalStreetCash,
          twoForOne: totalTwoForOne,
          reciprocal: totalReciprocal,
        },
      },
    },
    null,
    2,
  ),
);
