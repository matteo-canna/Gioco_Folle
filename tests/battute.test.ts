// Battute della mossa (ciclo 3, L2): il copione di ogni mossa deve tornare con i soldi, con i
// passaggi di proprietà e con i momenti forti, ed essere uguale in partita, replay e online.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, replay, type Action, type GameContext, type GameRules, type GameState } from '../src/engine';
import { BeatDeduper, beatsMoments, beatsMoney, describeStep, type Beat } from '../src/engine/beats';
import { bigMoments, moneyChanges } from '../src/engine/moments';
import { publicSnapshot } from '../src/net/continuity';
import { ctxWith, newGame, own, indexOf } from './helpers';

// Regole provate a rotazione: classica, città, piatto ed eventi, quote e prestiti, aste segrete…
export const BEAT_PRESETS: Partial<GameRules>[] = [
  {},
  { projects: true, chains: true },
  { parkPot: true, events: true, wheel: true },
  { shares: true, landmarks: true, loans: true },
  { secretAuctions: true, mortgageChoice: true, wealthTax: true, bankerRole: true },
  { sprintDie: true, secretGoals: true, buildCards: true, fastAuctions: true, heroes: true },
  { projects: true, chains: true, parkPot: true, events: true },
];

interface Played {
  ctx: GameContext;
  initial: GameState;
  actions: Action[];
  states: GameState[];
}

function play(g: number, maxRounds = 12): Played {
  const city = ['lago', 'alpi', 'venti'][g % 3];
  const ctx: GameContext = { board: boardChoice(city).data, cards };
  const players = 2 + (g % 3);
  const levels = ['facile', 'normale', 'difficile'] as const;
  const initial = createGame(
    Array.from({ length: players }, (_, i) => ({ name: `C${i}`, isBot: true, bot: { level: levels[(g + i) % 3], style: 'equilibrato' as const } })),
    ctx,
    { maxRounds, ...BEAT_PRESETS[g % BEAT_PRESETS.length] },
    5000 + g,
  );
  const states = [initial];
  const actions: Action[] = [];
  let s = initial;
  while (s.phase !== 'gameOver' && actions.length < 4000) {
    const a = chooseBotAction(s, ctx);
    s = applyAction(s, a, ctx);
    actions.push(a);
    states.push(s);
  }
  return { ctx, initial, actions, states };
}

function changedOwners(prev: GameState, next: GameState): string[] {
  const ids = new Set([...Object.keys(prev.ownership), ...Object.keys(next.ownership)]);
  return [...ids].filter((id) => (prev.ownership[id]?.owner ?? null) !== (next.ownership[id]?.owner ?? null));
}

// Pagamenti netti per il piatto della Panchina del Parco.
function potDelta(beats: Beat[]): number {
  return beats.reduce((a, b) => (b.type !== 'payment' ? a : a + (b.to === 'pot' ? b.amount! : 0) - (b.from === 'pot' ? b.amount! : 0)), 0);
}

describe('battute della mossa su 300 registri delle tre città', () => {
  it('soldi, proprietà e momenti forti tornano a ogni mossa', () => {
    let steps = 0;
    const reasons = new Set<string>();
    for (let g = 0; g < 300; g++) {
      const { ctx, states, actions } = play(g);
      for (let i = 1; i < states.length; i++) {
        const prev = states[i - 1];
        const next = states[i];
        const beats = describeStep(prev, next, actions[i - 1], ctx, { step: i });
        steps++;
        // la somma dei pagamenti per ogni posto è la variazione dei soldi (e lo stesso per il piatto)
        expect(beatsMoney(beats, next.players.length)).toEqual(moneyChanges(prev, next));
        expect(potDelta(beats)).toBe((next.pot ?? 0) - (prev.pot ?? 0));
        // nessun pagamento senza spiegazione
        for (const b of beats) if (b.type === 'payment') reasons.add(b.reason!);
        expect(beats.filter((b) => b.reason === 'other')).toEqual([]);
        // ogni casella che cambia padrone ha la sua battuta
        for (const id of changedOwners(prev, next)) {
          expect(beats.some((b) => (b.type === 'buy' || b.type === 'auctionEnd' || b.type === 'transfer') && b.spaces.includes(id))).toBe(true);
        }
        // momenti forti uguali a quelli degli avvisi
        expect(beatsMoments(beats)).toEqual(bigMoments(prev, next, ctx));
        // id unici e stabili
        expect(new Set(beats.map((b) => b.id)).size).toBe(beats.length);
        for (const b of beats) {
          expect(b.id.startsWith(`${i}:`)).toBe(true);
          expect(b.ms.normal).toBeGreaterThanOrEqual(b.ms.fast);
          expect(b.ms.fast).toBeGreaterThanOrEqual(b.ms.instant);
        }
      }
    }
    expect(steps).toBeGreaterThan(30_000);
    // le regole a rotazione toccano tutte le strade principali
    for (const r of ['rent', 'salary', 'purchase', 'auction', 'build', 'card', 'trade', 'project', 'chain', 'pot', 'share', 'dividend']) expect(reasons).toContain(r);
  }, 180_000);

  it('stesse battute in partita, replay e online (anche per chi guarda, senza dati privati)', () => {
    for (const g of [1, 4, 5, 9, 11, 13]) {
      const { ctx, initial, actions, states } = play(g, 10);
      // replay: rigiocando il registro dallo stato iniziale si ottengono gli stessi stati
      let s = structuredClone(initial);
      for (let i = 0; i < actions.length; i++) {
        const next = applyAction(s, actions[i], ctx);
        expect(describeStep(s, next, actions[i], ctx, { step: i + 1 })).toEqual(describeStep(states[i], states[i + 1], actions[i], ctx, { step: i + 1 }));
        s = next;
      }
      expect(replay(initial, actions, ctx)).toEqual(states[states.length - 1]);
      // online: ogni posto e chi guarda ricevono uno stato senza segreti, e le battute sono le stesse
      for (let i = 1; i < states.length; i++) {
        const full = describeStep(states[i - 1], states[i], actions[i - 1], ctx, { step: i });
        for (const seat of [null, 0, 1]) {
          const seen = describeStep(publicSnapshot(states[i - 1], seat), publicSnapshot(states[i], seat), null, ctx, { step: i });
          expect(seen).toEqual(full);
        }
        // nelle aste segrete l'offerta chiusa non ha importo nella battuta
        for (const b of full) if (b.type === 'bid' && b.msg?.k === 'log.secretBidSubmitted') expect(b.amount).toBeUndefined();
      }
    }
  }, 60_000);
});

describe('battute: casi mirati', () => {
  it('lancio, passi casella per casella e affitto da chi a chi', () => {
    const ctx = ctxWith(2, 4);
    const s = newGame();
    own(s, 'borgo-1', 1);
    const next = applyAction(s, { type: 'roll' }, ctx);
    const beats = describeStep(s, next, { type: 'roll' }, ctx, { step: 1 });
    expect(beats[0]).toMatchObject({ id: '1:0', type: 'dice', dice: [2, 4], double: false, players: [0] });
    expect(beats[1]).toMatchObject({ type: 'move', path: [1, 2, 3, 4, 5, 6], passGo: false, players: [0] });
    const rent = beats.find((b) => b.type === 'payment')!;
    expect(rent).toMatchObject({ from: 0, to: 1, reason: 'rent', spaces: ['borgo-1'] });
    expect(rent.amount).toBe(s.players[0].money - next.players[0].money);
  });

  it('passando dalla Partenza lo stipendio arriva dopo i passi', () => {
    const ctx = ctxWith(5, 6);
    const s = newGame();
    s.players[0].position = ctx.board.spaces.length - 3;
    const next = applyAction(s, { type: 'roll' }, ctx);
    const beats = describeStep(s, next, { type: 'roll' }, ctx);
    const move = beats.findIndex((b) => b.type === 'move');
    const salary = beats.findIndex((b) => b.reason === 'salary');
    expect(beats[move].passGo).toBe(true);
    expect(beats[move].path).toContain(0);
    expect(salary).toBe(move + 1);
    expect(beats[salary]).toMatchObject({ from: 'bank', to: 0 });
  });

  it('tre doppi: la pedina salta in Caserma', () => {
    const ctx = ctxWith(2, 2);
    const s = newGame();
    s.doublesInRow = 2;
    const next = applyAction(s, { type: 'roll' }, ctx);
    const beats = describeStep(s, next, { type: 'roll' }, ctx);
    expect(beats.find((b) => b.type === 'move')).toMatchObject({ jump: true, path: [indexOf('caserma')] });
    expect(beats.find((b) => b.type === 'jail')).toMatchObject({ jail: 'in', players: [0] });
  });

  it('scambio accettato: soldi e caselle in due battute distinte', () => {
    const ctx = ctxWith();
    let s = newGame();
    own(s, ctx.board.spaces[1].id, 0);
    s.phase = 'endTurn';
    s = applyAction(s, { type: 'proposeTrade', offer: { to: 1, give: { money: 0, spaces: [ctx.board.spaces[1].id] }, get: { money: 120, spaces: [] } } }, ctx);
    const next = applyAction(s, { type: 'acceptTrade' }, ctx);
    const beats = describeStep(s, next, { type: 'acceptTrade' }, ctx);
    expect(beats.map((b) => b.type)).toEqual(['trade', 'payment', 'transfer']);
    expect(beats[1]).toMatchObject({ from: 1, to: 0, amount: 120, reason: 'trade' });
    expect(beats[2]).toMatchObject({ owner: { from: 0, to: 1 }, spaces: [ctx.board.spaces[1].id] });
  });

  it('nomi uguali: il pagamento va al posto giusto', () => {
    const ctx = ctxWith(2, 4);
    const s = newGame(['Ale', 'Ale']);
    own(s, 'borgo-1', 1);
    const next = applyAction(s, { type: 'roll' }, ctx);
    expect(beatsMoney(describeStep(s, next, { type: 'roll' }, ctx), 2)).toEqual(moneyChanges(s, next));
  });

  it('nessuna battuta ripetuta: stato ricevuto due volte, annulla e rifai', () => {
    const ctx = ctxWith();
    let s = newGame();
    own(s, ctx.board.spaces[1].id, 0);
    s.phase = 'endTurn';
    const d = new BeatDeduper();
    const next = applyAction(s, { type: 'mortgage', spaceId: ctx.board.spaces[1].id }, ctx);
    const beats = describeStep(s, next, null, ctx, { step: 5 });
    expect(d.fresh(beats)).toHaveLength(beats.length);
    // stessa mossa ricevuta di nuovo (stato rimandato online, ridisegno dopo ricarica)
    expect(d.fresh(describeStep(s, next, null, ctx, { step: 5 }))).toEqual([]);
    // annulla: si torna alla mossa 4; rifacendo la stessa mossa le battute si vedono di nuovo
    d.rewind(4);
    expect(d.fresh(describeStep(s, next, null, ctx, { step: 5 }))).toHaveLength(beats.length);
    // senza numero di mossa l'id viene dallo stato: due mosse diverse senza righe nel registro non si confondono
    s = next;
    const a = describeStep(s, s, null, ctx);
    expect(a).toEqual([]);
  });

  it('il numero della mossa manca: id dall\'impronta dello stato, sempre uguale', () => {
    const ctx = ctxWith(1, 2);
    const s = newGame();
    const next = applyAction(s, { type: 'roll' }, ctx);
    const a = describeStep(s, next, null, ctx);
    const b = describeStep(structuredClone(s), structuredClone(next), { type: 'roll' }, ctx);
    expect(a.map((x) => x.id)).toEqual(b.map((x) => x.id));
    expect(a[0].id).toMatch(/^e\d+-[0-9a-z]+:0$/);
  });
});
