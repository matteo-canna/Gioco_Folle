import type { LogLine } from '../engine';
import type { ToolIconName } from './mapTools';

const icons = {
  info: 'flag', dice: 'dice', move: 'pin', payment: 'tax',
  purchase: 'collection', build: 'house', auction: 'auction',
  card: 'card', trade: 'trade', finance: 'vault', penalty: 'lock',
  objective: 'trophy', event: 'calendar',
} satisfies Record<string, ToolIconName>;

type Category = keyof typeof icons;

const categories = {
  dice: ['rolls', 'sprintSteps', 'sprintBargain', 'sprintFull'],
  move: ['lands', 'turn'],
  payment: ['rent', 'tax', 'passGo', 'pot', 'interest', 'interestReceived', 'dividend', 'marketHall', 'wealthTax', 'eventGain', 'eventPay'],
  purchase: ['buys', 'declines', 'buysShare', 'sellsShare'],
  build: ['builds', 'buildsMany', 'buildsLandmark', 'sellsHouse', 'sellsHouseMany', 'sellsLandmark'],
  auction: ['auction', 'secretAuction', 'secretBidSubmitted', 'toAuction', 'bids', 'passes', 'auctionWon', 'noBids', 'nobodyCanBid'],
  card: ['draws', 'chooses', 'buildCard'],
  trade: ['proposes', 'accepts', 'counters', 'rejects'],
  finance: ['mortgages', 'mortgagesMany', 'unmortgages', 'takeLoan', 'repayLoan', 'loanInstallment', 'redeemsReceived', 'keepsMortgaged'],
  penalty: ['toJail', 'jailDouble', 'jailFine', 'jailCard', 'threeDoubles', 'bankrupt'],
  objective: ['wins', 'teamWins', 'timeUp', 'teamTimeUp', 'goalWorth', 'goalGroups', 'goalSide'],
} satisfies Partial<Record<Category, string[]>>;

const byKey = new Map<string, Category>();
for (const [category, keys] of Object.entries(categories)) {
  for (const key of keys) byKey.set('log.' + key, category as Category);
}

export function operationStyle(line: LogLine) {
  const key = typeof line === 'string' ? '' : line.k;
  const category = byKey.get(key) ??
    (key === 'moment.bankrupt' ? 'penalty' :
      key.startsWith('moment.') ? 'objective' :
      /^(cron\.|log\.(event|market)\.)/.test(key) ? 'event' : 'info');
  return { category, icon: icons[category] };
}

const beatCategories: Partial<Record<string, Category>> = {
  buy: 'purchase', decline: 'purchase', payment: 'payment',
  auctionStart: 'auction', bid: 'auction', auctionPass: 'auction', auctionEnd: 'auction',
  mortgage: 'finance', unmortgage: 'finance', loan: 'finance', share: 'finance',
  trade: 'trade', transfer: 'trade', project: 'build', chain: 'build',
  build: 'build', sell: 'build', landmark: 'build', hotel: 'build',
  jail: 'penalty', bankrupt: 'penalty',
  turn: 'move', move: 'move', event: 'event',
  goal: 'objective', groupComplete: 'objective', gameOver: 'objective',
};

export function operationBeatCategory(type: string): Category {
  return beatCategories[type] ?? 'info';
}
