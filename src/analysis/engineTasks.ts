// Calcoli pesanti del motore (ciclo 3, L4), raccolti in un elenco unico: li esegue il motore in
// background (engineWorker.ts) o, se il Worker non parte, la pagina stessa (engineClient.ts).
// Puro: stessi argomenti, stesso risultato, in qualunque dei due posti.
import { botPlans, chooseBotAction, type Action, type GameContext, type GameState } from '../engine';
import { forecast, type ForecastOptions } from './forecast';
import { compareChoices, type CompareOptions } from './training';
import { tradeAlternatives, type TradeOptionsInput } from './tradeOptions';
import { prepareReplay, type Prepared } from './replayIndex';
import type { BotPlan, ChoiceComparison, Forecast, TradeAlternative } from '../contracts/cycle2';

// Indice del replay in forma spedibile (le mappe diventano elenchi).
export interface PlainPrepared extends Omit<Prepared, 'checkpoints'> {
  checkpoints: [number, GameState][];
}

export interface EngineTasks {
  botAction: (state: GameState) => Action;
  botPlans: (state: GameState, seat: number, budget?: number) => BotPlan[];
  forecast: (state: GameState, player: number, opts?: ForecastOptions) => Forecast;
  compareChoices: (state: GameState, choices: readonly Action[], opts?: CompareOptions) => ChoiceComparison;
  tradeAlternatives: (state: GameState, from: number, opts?: TradeOptionsInput) => TradeAlternative[];
  replayIndex: (file: { initial: GameState; actions: readonly Action[] }, every?: number) => PlainPrepared;
}
export type EngineTask = keyof EngineTasks;

export function runTask<K extends EngineTask>(task: K, args: Parameters<EngineTasks[K]>, ctx: GameContext): ReturnType<EngineTasks[K]> {
  const plain: GameContext = { board: ctx.board, cards: ctx.cards };
  const a = args as unknown[];
  switch (task) {
    case 'botAction':
      return chooseBotAction(a[0] as GameState, plain) as ReturnType<EngineTasks[K]>;
    case 'botPlans':
      return botPlans(a[0] as GameState, plain, a[1] as number, a[2] as number | undefined) as ReturnType<EngineTasks[K]>;
    case 'forecast':
      return forecast(a[0] as GameState, plain, a[1] as number, (a[2] as ForecastOptions) ?? {}) as ReturnType<EngineTasks[K]>;
    case 'compareChoices':
      return compareChoices(a[0] as GameState, plain, a[1] as Action[], (a[2] as CompareOptions) ?? {}) as ReturnType<EngineTasks[K]>;
    case 'tradeAlternatives':
      return tradeAlternatives(a[0] as GameState, plain, a[1] as number, (a[2] as TradeOptionsInput) ?? {}) as ReturnType<EngineTasks[K]>;
    case 'replayIndex': {
      const p = prepareReplay(a[0] as { initial: GameState; actions: Action[] }, plain, a[1] as number | undefined);
      return { ...p, checkpoints: [...p.checkpoints.entries()] } as ReturnType<EngineTasks[K]>;
    }
    default:
      throw new Error(`compito sconosciuto: ${String(task)}`);
  }
}

// Messaggi tra la pagina e il motore in background.
export type ToEngine =
  | { t: 'ctx'; id: number; ctx: { board: GameContext['board']; cards: GameContext['cards'] } }
  | { t: 'run'; id: number; ctx: number; task: EngineTask; args: unknown[]; cityRules: boolean }
  | { t: 'cancel'; id: number }
  | { t: 'ping' };
export type FromEngine = { t: 'ready' } | { t: 'done'; id: number; result: unknown } | { t: 'error'; id: number; message: string };
