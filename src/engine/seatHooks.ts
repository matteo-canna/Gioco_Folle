// Aggancio delle mosse di chi tiene la partita (il "giocatore uno"): cambiare nome, personaggio o
// chi gioca un posto, e togliere un giocatore. Il codice sta in un pezzo caricato a parte
// (seatRules.ts), come le regole della campagna: chi non le usa non lo scarica. Prima di applicare
// o rigiocare una di queste mosse bisogna aspettare ensureSeatRules() (le prove lo caricano subito).
import type { Action } from './rules';
import type { GameContext, GameState, PlayerStats } from './state';
import type { MsgKey, Params } from '../i18n';

// Pezzi interni del motore che servono a queste mosse.
export interface SeatTools {
  log(state: GameState, k: MsgKey, p?: Params): void;
  stat(state: GameState, playerId: number): PlayerStats;
  nextPlayer(state: GameState, ctx: GameContext): void;
  recordHistory(state: GameState, ctx: GameContext): void;
}

export type SeatAction = Extract<Action, { type: 'editPlayer' | 'removePlayer' }>;

export interface SeatRules {
  apply(state: GameState, action: SeatAction, ctx: GameContext, tools: SeatTools): void;
}

let installed: SeatRules | null = null;

export function installSeatRules(rules: SeatRules): void {
  installed = rules;
}

export function seatRules(): SeatRules | null {
  return installed;
}

export function isSeatAction(action: Action | null | undefined): action is SeatAction {
  return action?.type === 'editPlayer' || action?.type === 'removePlayer';
}

// Carica queste mosse (una volta sola; le volte dopo è immediato).
export function ensureSeatRules(): Promise<void> {
  return installed ? Promise.resolve() : import('./seatRules').then(() => undefined);
}
