// C8: allenamento con scenari alternativi.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, type Action, type GameContext, type GameState } from '../src/engine';
import { branchAt, canRetry, compareChoices, EXERCISES, exerciseStart, gradeExercise, hintFor } from '../src/analysis/training';

const ctxOf = (id: string): GameContext => ({ board: boardChoice(id).data, cards });

describe('esercizi', () => {
  it('12 esercizi, 4 per città, ognuno con almeno due scelte legali dallo stato ricostruito', () => {
    expect(EXERCISES).toHaveLength(12);
    for (const c of ['lago', 'alpi', 'venti']) expect(EXERCISES.filter((e) => e.boardId === c)).toHaveLength(4);
    for (const def of EXERCISES) {
      const ctx = ctxOf(def.boardId);
      const s = exerciseStart(def, ctx);
      expect(exerciseStart(def, ctx)).toEqual(s); // recuperabile: stesso stato ogni volta
      expect(def.choices.length).toBeGreaterThanOrEqual(2);
      for (const c of def.choices) expect(() => applyAction(s, c, ctx), `${def.id}: ${JSON.stringify(c)}`).not.toThrow();
      if (def.landOn && def.moves[0]?.type === 'roll') expect(ctx.board.spaces[s.players[0].position].id).toBe(def.landOn);
    }
  });

  it('confronto con gli stessi campioni: deterministico, con indicatori e incertezza; isolato', () => {
    const def = EXERCISES.find((e) => e.id === 'venti-asta-saline')!;
    const ctx = ctxOf(def.boardId);
    const s = exerciseStart(def, ctx);
    const before = structuredClone(s);
    const store = new Map([['sdrogopoli-profilo', '{"games":3}']]);
    const snapshot = JSON.stringify([...store]);
    const a = compareChoices(s, ctx, def.choices, { samples: 8, horizonRounds: 3 });
    const b = compareChoices(s, ctx, def.choices, { samples: 8, horizonRounds: 3 });
    expect(b).toEqual(a);
    expect(s).toEqual(before); // lo stato reale non cambia
    expect(JSON.stringify([...store])).toBe(snapshot); // nessuna scrittura
    for (const c of a.choices) {
      expect(c.low).toBeLessThanOrEqual(c.meanWorth);
      expect(c.high).toBeGreaterThanOrEqual(c.meanWorth);
      expect(c.winRate).toBeGreaterThanOrEqual(0);
    }
    expect(a.samples).toBe(8);
  });

  it('una scelta non legale viene segnata e non vince', () => {
    const def = EXERCISES[0];
    const ctx = ctxOf(def.boardId);
    const s = exerciseStart(def, ctx);
    const r = compareChoices(s, ctx, [{ type: 'buy' }, { type: 'endTurn' }], { samples: 4, horizonRounds: 1 });
    expect(r.choices[1].reasons).toEqual(['illegal']);
    expect(r.best === null || r.best === 0).toBe(true);
  });

  it('suggerimenti progressivi, valutazione e seconda prova', () => {
    const def = EXERCISES[1];
    expect(hintFor(def, 0)).toEqual([def.hints[0]]);
    expect(hintFor(def, 2)).toEqual(def.hints);
    const cmp = { samples: 8, horizonRounds: 3, best: 1, choices: [{ action: def.choices[0], meanWorth: 1, low: 0, high: 2, winRate: 0, bankruptRate: 0, reasons: [] }, { action: def.choices[1], meanWorth: 3, low: 2, high: 4, winRate: 0, bankruptRate: 0, reasons: [] }] };
    const first = gradeExercise(def, cmp, 0, 1, 1);
    expect(first).toEqual({ exerciseId: def.id, attempt: 1, choice: 0, correct: false, hintsUsed: 1 });
    expect(canRetry(first)).toBe(true);
    const second = gradeExercise(def, cmp, 1, 2, 2);
    expect(second.correct).toBe(true);
    expect(canRetry(second)).toBe(false);
    expect(gradeExercise(def, { ...cmp, best: null }, 0, 1, 0).correct).toBe(true); // differenza incerta: vanno bene entrambe
  });
});

describe('ramo alternativo da "Dove ho perso?"', () => {
  it('branchAt ricostruisce lo stato prima della mossa e non tocca il registro', () => {
    const ctx = ctxOf('lago');
    const initial = createGame([{ name: 'Anna' }, { name: 'Bruno', isBot: true }], ctx, { seatBonus: 0 }, 77);
    let s: GameState = initial;
    const actions: Action[] = [];
    const states = [s];
    for (let i = 0; i < 60 && s.phase !== 'gameOver'; i++) {
      const a = chooseBotAction(s, ctx);
      actions.push(a);
      s = applyAction(s, a, ctx);
      states.push(s);
    }
    const copy = structuredClone(actions);
    const decision = actions.findIndex((a) => a.type === 'buy' || a.type === 'decline');
    expect(branchAt({ initial, actions }, decision, ctx)).toEqual(states[decision]);
    expect(actions).toEqual(copy);
    expect(branchAt({ initial, actions }, 9999, ctx)).toBeNull();
    // l'alternativa (decline al posto di buy, o viceversa) si confronta con la mossa giocata
    const at = branchAt({ initial, actions }, decision, ctx)!;
    const alt: Action = actions[decision].type === 'buy' ? { type: 'decline' } : { type: 'buy' };
    const cmp = compareChoices(at, ctx, [actions[decision], alt], { samples: 4, horizonRounds: 2 });
    expect(cmp.choices).toHaveLength(2);
  });
});
