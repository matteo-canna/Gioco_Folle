// Impronte di partite classiche (C17): stesse partite tra computer, regole di base, semi fissi.
// L'impronta (FNV-1a sul JSON dello stato finale) deve essere identica a quella di main prima del
// ciclo 2: le regole nuove sono spente e non devono cambiare niente.
// Usa solo funzioni che esistevano già prima del ciclo 2, così si può lanciare anche su main.
import { boardChoice, cards } from '../../src/data';
import { applyAction, chooseBotAction, createGame, type GameContext, type GameState } from '../../src/engine';

export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export interface Golden {
  id: string;
  actions: number;
  rounds: number;
  winner: number | null;
  hash: string;
}

export const GOLDEN_GAMES: { board: string; players: number; seed: number; preset: Record<string, unknown> }[] = [
  ...['lago', 'alpi', 'venti'].flatMap((board) => [
    { board, players: 4, seed: 11, preset: {} },
    { board, players: 3, seed: 23, preset: { maxRounds: 20 } },
    { board, players: 2, seed: 37, preset: { secretGoals: true, loans: true } },
  ]),
  { board: 'citta', players: 4, seed: 5, preset: { secretAuctions: true, landmarks: true } },
];

export function playGolden(g: (typeof GOLDEN_GAMES)[number]): Golden {
  const ctx: GameContext = { board: boardChoice(g.board).data, cards };
  const styles = ['equilibrato', 'costruttore', 'prudente', 'mercante'] as const;
  const levels = ['normale', 'difficile', 'facile', 'normale'] as const;
  let s: GameState = createGame(Array.from({ length: g.players }, (_, i) => ({ name: `C${i}`, isBot: true, bot: { level: levels[i], style: styles[i] } })), ctx, g.preset, g.seed);
  let n = 0;
  while (s.phase !== 'gameOver' && n < 30000) {
    s = applyAction(s, chooseBotAction(s, ctx), ctx);
    n++;
  }
  return { id: `${g.board}-${g.players}-${g.seed}`, actions: n, rounds: s.round, winner: s.winner, hash: hashText(JSON.stringify(s)) };
}

export function goldenHashes(): Golden[] {
  return GOLDEN_GAMES.map(playGolden);
}
