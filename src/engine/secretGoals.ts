// Obiettivi segreti (regola facoltativa): a inizio partita ognuno riceve una carta nascosta;
// chi la completa la scopre e incassa un premio dalla banca.
// Modulo puro: la distribuzione dipende solo dal seme, quindi non cambia i dadi né le carte.
import type { GameContext, GameState } from './state';

export const SECRET_GOAL_IDS = ['stations2', 'utility1', 'group1', 'houses6', 'props7', 'cash2000', 'trade1', 'side4'] as const;
export type SecretGoalId = (typeof SECRET_GOAL_IDS)[number];

export interface SecretGoal {
  id: SecretGoalId;
  // giro in cui è stato completato (assente finché resta segreto)
  doneRound?: number;
}

// Premio per chi completa il suo obiettivo.
export const SECRET_GOAL_BONUS = 200;
// Soldi in contanti da avere per "cash2000" oltre a quelli di partenza.
export const SECRET_CASH_EXTRA = 500;

function owned(state: GameState, player: number): string[] {
  return Object.entries(state.ownership)
    .filter(([, o]) => o.owner === player)
    .map(([id]) => id);
}

// Obiettivi possibili su questo tabellone (servono almeno due stazioni, una società, quattro caselle per lato...).
export function availableGoals(ctx: GameContext): SecretGoalId[] {
  const count = (type: string) => ctx.board.spaces.filter((s) => s.type === type).length;
  return SECRET_GOAL_IDS.filter((id) => (id === 'stations2' ? count('station') >= 2 : id === 'utility1' ? count('utility') >= 1 : true));
}

// Generatore piccolo e indipendente da quello della partita (mulberry32).
function seeded(seed: number): () => number {
  let a = (seed ^ 0x5ec2e7) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Una carta diversa per ognuno (con più giocatori che carte si ricomincia dal mazzo).
export function dealSecretGoals(players: number, ctx: GameContext, seed: number): SecretGoal[] {
  const rng = seeded(seed);
  const deck = [...availableGoals(ctx)];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return Array.from({ length: players }, (_, i) => ({ id: deck[i % deck.length] }));
}

// Vero se il giocatore ha raggiunto l'obiettivo adesso.
export function secretGoalMet(state: GameState, ctx: GameContext, player: number, id: SecretGoalId): boolean {
  const mine = owned(state, player);
  const typeCount = (type: string) => mine.filter((sid) => ctx.board.spaces.find((s) => s.id === sid)?.type === type).length;
  switch (id) {
    case 'stations2':
      return typeCount('station') >= 2;
    case 'utility1':
      return typeCount('utility') >= 1;
    case 'group1':
      return ctx.board.groups.some((g) => {
        const ids = ctx.board.spaces.filter((s) => s.type === 'property' && s.group === g.id).map((s) => s.id);
        return ids.length > 0 && ids.every((sid) => state.ownership[sid]?.owner === player);
      });
    case 'houses6':
      return mine.reduce((sum, sid) => sum + (state.ownership[sid]?.houses ?? 0), 0) >= 6;
    case 'props7':
      return mine.length >= 7;
    case 'cash2000':
      return state.players[player].money >= (state.rules?.startingMoney ?? 1500) + SECRET_CASH_EXTRA;
    case 'trade1':
      return (state.stats[player]?.trades ?? 0) >= 1;
    case 'side4': {
      const side = ctx.board.spaces.length / 4;
      return [0, 1, 2, 3].some((k) => mine.filter((sid) => Math.floor(ctx.board.spaces.findIndex((s) => s.id === sid) / side) === k).length >= 4);
    }
  }
}
