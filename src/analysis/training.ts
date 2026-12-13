// Allenamento con scenari alternativi (C8). Due usi:
//  1. dal riepilogo "Dove ho perso?": branchAt riapre la partita allo stato prima di una scelta
//     (gli indici sono quelli di matchLessons, Lesson.move) e compareChoices confronta la mossa
//     giocata con un'alternativa;
//  2. 12 esercizi (4 per città) che partono da uno stato iniziale e da una sequenza di mosse.
// Isolamento totale: funzioni pure su copie. Niente profilo, statistiche, XP, salvataggi o partite
// online: chi chiama non deve registrare nulla di quello che succede qui.
import { applyAction, chooseBotAction, createGame, explainBotAction, netWorth, rollDice, stateRng, type Action, type GameContext, type GameState, type PlayerSetup } from '../engine';
import type { ChoiceComparison, ChoiceEstimate, ExerciseAttempt, ExerciseDef } from '../contracts/cycle2';

export const TRAINING_SAMPLES = 32;
export const TRAINING_HORIZON = 6;
// Livello dei computer che giocano le prove (anche al posto della persona).
const PLAYOUT = { level: 'difficile' as const, style: 'equilibrato' as const };

// Stato prima della mossa "move" del registro (lo stato su cui si è deciso). null se il registro
// si interrompe prima. Non tocca il salvataggio: rigioca su copie.
export function branchAt(file: { initial: GameState; actions: readonly Action[] }, move: number, ctx: GameContext): GameState | null {
  const replayCtx: GameContext = { board: ctx.board, cards: ctx.cards };
  let s = structuredClone(file.initial);
  for (let i = 0; i < move; i++) {
    const a = file.actions[i];
    if (!a) return null;
    try {
      s = applyAction(s, a, replayCtx);
    } catch {
      return null;
    }
  }
  return s;
}

function mix(seed: number, i: number): number {
  let h = (seed ^ Math.imul(i + 1, 2654435761)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

function actor(s: GameState): number {
  if (s.trade) return s.trade.to;
  if (s.phase === 'auction' && s.auction) return s.auction.bidders[s.auction.turn];
  if (s.phase === 'mortgageChoice' && s.pendingMortgages?.length) return s.pendingMortgages[0].playerId;
  return s.current;
}

// Gioca col computer per tutti fino a "rounds" giri dopo l'inizio (o alla fine della partita).
function playout(start: GameState, ctx: GameContext, rounds: number): GameState {
  let s = start;
  const end = start.round + rounds;
  let guard = 0;
  while (s.phase !== 'gameOver' && s.round < end && guard++ < 4000) {
    const who = actor(s);
    const view = s.players[who].bot ? s : { ...s, players: s.players.map((p, i) => (i === who ? { ...p, bot: PLAYOUT } : p)) };
    s = applyAction(s, chooseBotAction(view, ctx), ctx);
  }
  return s;
}

export interface CompareOptions {
  samples?: number;
  horizonRounds?: number;
  seed?: number;
}

// Confronta scelte legali dallo stesso stato con gli stessi campioni casuali: per il campione i
// ogni scelta riparte con lo stesso stato del generatore, quindi dadi e carte sono gli stessi.
export function compareChoices(state: GameState, ctx: GameContext, choices: readonly Action[], opts: CompareOptions = {}): ChoiceComparison {
  const samples = Math.max(4, Math.floor(opts.samples ?? TRAINING_SAMPLES));
  const horizonRounds = Math.max(1, Math.floor(opts.horizonRounds ?? TRAINING_HORIZON));
  const seed = (opts.seed ?? state.seed ?? 0) >>> 0;
  const me = actor(state);
  const playCtx: GameContext = { board: ctx.board, cards: ctx.cards };
  const paired: number[][] = [];
  const out: ChoiceEstimate[] = choices.map((action) => {
    const worth: number[] = [];
    paired.push(worth);
    let wins = 0;
    let broke = 0;
    let legal = true;
    for (let i = 0; i < samples; i++) {
      const s0 = structuredClone(state);
      s0.rngState = mix(seed, i);
      let s: GameState;
      try {
        s = applyAction(s0, action, playCtx);
      } catch {
        legal = false;
        break;
      }
      s = playout(s, playCtx, horizonRounds);
      const w = s.players[me].bankrupt ? 0 : netWorth(s, playCtx, me);
      worth.push(w);
      if (s.players[me].bankrupt) broke++;
      const best = Math.max(...s.players.map((p) => (p.bankrupt ? -1 : netWorth(s, playCtx, p.id))));
      if (s.winner === me || (s.winner === null && w === best && !s.players[me].bankrupt)) wins++;
    }
    const reasons = legal ? explainBotAction(state, action, playCtx).map((r) => r.code) : ['illegal'];
    if (!legal || !worth.length) return { action, meanWorth: 0, low: 0, high: 0, winRate: 0, bankruptRate: 0, reasons };
    const mean = worth.reduce((a, b) => a + b, 0) / worth.length;
    const sd = Math.sqrt(worth.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, worth.length - 1));
    const half = (1.645 * sd) / Math.sqrt(worth.length);
    return { action, meanWorth: Math.round(mean), low: Math.round(mean - half), high: Math.round(mean + half), winRate: wins / worth.length, bankruptRate: broke / worth.length, reasons };
  });
  // la migliore solo se batte tutte le altre con margine certo: differenze campione per campione
  // (stessi dadi), limite inferiore al 90% sopra zero
  let best: number | null = null;
  let edge: number | undefined;
  out.forEach((c, i) => {
    if (c.reasons.includes('illegal')) return;
    let worst = Infinity;
    for (let j = 0; j < out.length; j++) {
      if (j === i || out[j].reasons.includes('illegal')) continue;
      const d = paired[i].map((w, k) => w - (paired[j][k] ?? 0));
      const m = d.reduce((a, b) => a + b, 0) / d.length;
      const sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, d.length - 1));
      worst = Math.min(worst, m - (1.645 * sd) / Math.sqrt(d.length));
    }
    if (worst > 0 && worst !== Infinity) {
      best = i;
      edge = Math.round(worst);
    }
  });
  return { samples, horizonRounds, choices: out, best, ...(edge !== undefined ? { edge } : {}) };
}

// ---------- esercizi ----------

const ex = (id: string, boardId: ExerciseDef['boardId'], seed: number, landOn: string, extra: Partial<ExerciseDef> & Pick<ExerciseDef, 'choices'>): ExerciseDef => ({
  id,
  boardId,
  setup: { seed, ...(extra.setup ?? {}) },
  landOn,
  players: extra.players ?? 3,
  moves: extra.moves ?? [{ type: 'roll' }],
  choices: extra.choices,
  hints: [`training.${id}.hint1`, `training.${id}.hint2`, `training.${id}.hint3`],
});

export const EXERCISES: readonly ExerciseDef[] = [
  // Lago: liquidità e rendite
  ex('lago-chiudi-pescatori', 'lago', 11, 'lg-pescatori-2', { setup: { seed: 11, owned: { 'lg-pescatori-1': [0, 0] } }, choices: [{ type: 'buy' }, { type: 'decline' }] }),
  ex('lago-casa-o-cassa', 'lago', 12, 'lg-caserma', { setup: { seed: 12, money: [260, 1500, 1500], owned: { 'lg-darsena-1': [0, 0], 'lg-darsena-2': [0, 0], 'lg-darsena-3': [0, 0], 'lg-castello-1': [1, 3], 'lg-castello-2': [1, 3], 'lg-castello-3': [1, 3] } }, choices: [{ type: 'build', spaceId: 'lg-darsena-3' }, { type: 'endTurn' }] }),
  ex('lago-mercato-coperto', 'lago', 13, 'lg-caserma', { setup: { seed: 13, money: [700, 1500, 1500], rules: { projects: true } }, choices: [{ type: 'contributeProject', projectId: 'lago-mercato', amount: 120 }, { type: 'endTurn' }] }),
  ex('lago-ipoteca', 'lago', 14, 'lg-caserma', { setup: { seed: 14, money: [900, 1500, 1500], owned: { 'lg-riviera-1': [0, 0], 'lg-riviera-2': [0, 0], 'lg-riviera-3': [0, 0] } }, choices: [{ type: 'mortgage', spaceId: 'lg-riviera-1' }, { type: 'endTurn' }] }),
  // Alpi: pianificazione e riserve
  ex('alpi-terza-casa', 'alpi', 21, 'al-caserma', { setup: { seed: 21, money: [520, 1500, 1500], owned: { 'al-alpeggio-1': [0, 2], 'al-alpeggio-2': [0, 2] } }, choices: [{ type: 'build', spaceId: 'al-alpeggio-1' }, { type: 'endTurn' }] }),
  ex('alpi-cima-cara', 'alpi', 22, 'al-cima-2', { setup: { seed: 22, money: [520, 1500, 1500], owned: { 'al-malga-1': [1, 2], 'al-malga-2': [1, 2], 'al-malga-3': [1, 2] } }, choices: [{ type: 'buy' }, { type: 'decline' }] }),
  ex('alpi-stazione-riserva', 'alpi', 23, 'al-caserma', { setup: { seed: 23, money: [380, 1500, 1500], rules: { projects: true }, owned: { 'al-chalet-1': [1, 3], 'al-chalet-2': [1, 3], 'al-chalet-3': [1, 3] } }, choices: [{ type: 'contributeProject', projectId: 'alpi-stazione', amount: 100 }, { type: 'endTurn' }] }),
  ex('alpi-bosco-o-cascate', 'alpi', 24, 'al-bosco-3', { setup: { seed: 24, owned: { 'al-bosco-1': [0, 0], 'al-bosco-2': [0, 0] } }, choices: [{ type: 'buy' }, { type: 'decline' }] }),
  // Venti: aste e scambi
  ex('venti-asta-saline', 'venti', 31, 've-saline-3', { setup: { seed: 31, owned: { 've-saline-1': [0, 0], 've-saline-2': [0, 0] } }, moves: [{ type: 'roll' }, { type: 'decline' }], choices: [{ type: 'bid', amount: 150 }, { type: 'pass' }] }),
  ex('venti-asta-inutile', 'venti', 32, 've-vigne-1', { setup: { seed: 32, money: [450, 1500, 1500] }, moves: [{ type: 'roll' }, { type: 'decline' }], choices: [{ type: 'bid', amount: 280 }, { type: 'pass' }] }),
  ex('venti-fermata', 'venti', 33, 've-fermata-sud', { setup: { seed: 33, owned: { 've-fermata-nord': [0, 0], 've-fermata-est': [0, 0] } }, choices: [{ type: 'buy' }, { type: 'decline' }] }),
  ex('venti-porticciolo', 'venti', 36, 've-caserma', { setup: { seed: 36, money: [600, 1500, 1500], owned: { 've-porticciolo-1': [0, 0], 've-porticciolo-2': [0, 0], 've-porticciolo-3': [0, 0] } }, choices: [{ type: 'build', spaceId: 've-porticciolo-3' }, { type: 'endTurn' }] }),
];

export function findExercise(id: string): ExerciseDef | undefined {
  return EXERCISES.find((e) => e.id === id);
}

const NAMES = ['Tu', 'Bruno', 'Carla', 'Dario'];

// Stato della domanda: partita iniziale, situazione dichiarata, posizione calcolata dal seme perché
// il primo lancio arrivi su "landOn", poi le mosse dell'esercizio.
export function exerciseStart(def: ExerciseDef, ctx: GameContext): GameState {
  const players: PlayerSetup[] = Array.from({ length: def.players }, (_, i) => (i === 0 ? { name: NAMES[0] } : { name: NAMES[i], isBot: true, bot: { level: 'normale', style: 'equilibrato' } }));
  let s = createGame(players, { board: ctx.board, cards: ctx.cards }, { seatBonus: 0, ...def.setup.rules }, def.setup.seed);
  def.setup.money?.forEach((m, i) => s.players[i] && (s.players[i].money = m));
  for (const [space, [seat, houses]] of Object.entries(def.setup.owned ?? {})) s.ownership[space] = { owner: seat, houses, mortgaged: false };
  def.setup.positions?.forEach((pos, i) => s.players[i] && (s.players[i].position = pos));
  if (def.landOn) {
    const size = ctx.board.spaces.length;
    const target = ctx.board.spaces.findIndex((x) => x.id === def.landOn);
    const probe = { rngState: s.rngState, seed: s.seed } as GameState;
    const roll = rollDice(stateRng(probe));
    s.players[0].position = (((target - roll.total) % size) + size) % size;
  }
  const playCtx: GameContext = { board: ctx.board, cards: ctx.cards };
  for (const a of def.moves) s = applyAction(s, a, playCtx);
  return s;
}

// Suggerimenti progressivi: con "used" suggerimenti già visti si mostra il successivo.
export function hintFor(def: ExerciseDef, used: number): string[] {
  return def.hints.slice(0, Math.max(0, Math.min(def.hints.length, used + 1)));
}

// Valuta una risposta. "comparison" è il confronto calcolato sulle scelte dell'esercizio:
// giusta la scelta migliore; se la differenza sta nell'incertezza, va bene qualunque scelta legale.
export function gradeExercise(def: ExerciseDef, comparison: ChoiceComparison, choice: number, attempt: 1 | 2, hintsUsed: number): ExerciseAttempt {
  const legal = !!comparison.choices[choice] && !comparison.choices[choice].reasons.includes('illegal');
  const correct = legal && (comparison.best === null || comparison.best === choice);
  return { exerciseId: def.id, attempt, choice, correct, hintsUsed: Math.max(0, Math.min(def.hints.length, hintsUsed)) };
}

// Si può fare la seconda prova? Solo dopo una prima risposta sbagliata.
export function canRetry(previous: ExerciseAttempt | null): boolean {
  return !!previous && previous.attempt === 1 && !previous.correct;
}
