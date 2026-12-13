// Ciclo 3 (L13): invarianti di battute, vista privata e motore in background, nel laboratorio.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, type GameContext } from '../src/engine';
import { checkBeats, checkPrivateView, checkWorkerResult } from '../src/analysis/invariants';
import { privateView } from '../src/net/privateView';
import { describeStep } from '../src/engine/beats';
import { runLab } from '../scripts/lib/laboratorio';

describe('invarianti del ciclo 3', () => {
  it('uno scambio che completa un obiettivo segreto paga il premio senza anomalie', () => {
    // alpi, 3 giocatori, seme 8: allo scambio del passo 78 chi riceve completa il suo obiettivo
    const run = runLab({ seeds: 1, firstSeed: 8, cities: ['alpi'], players: [3], rules: { projects: true, chains: true, secretGoals: true, secretAuctions: true }, deep: true });
    expect(run.anomalies).toEqual([]);
  });
  it('laboratorio con i controlli profondi: nessuna anomalia', () => {
    const run = runLab({ seeds: 2, players: [3, 4], rules: { projects: true, chains: true, secretGoals: true, secretAuctions: true, maxRounds: 25 }, deep: true });
    expect(run.games.length).toBe(12);
    expect(run.anomalies).toEqual([]);
  }, 120_000);

  it('le prove si accorgono degli errori', () => {
    const ctx: GameContext = { board: boardChoice('lago').data, cards };
    let s = createGame([{ name: 'A' }, { name: 'B', isBot: true, bot: { level: 'normale', style: 'equilibrato' } }], ctx, { secretGoals: true }, 3);
    let found = false;
    for (let i = 0; i < 400 && !found; i++) {
      const a = chooseBotAction(s, ctx);
      const next = applyAction(s, a, ctx);
      const beats = describeStep(s, next, a, ctx, { step: i + 1 });
      expect(checkBeats(s, next, a, ctx, i + 1, beats)).toEqual([]);
      const pay = beats.find((b) => b.type === 'payment' && typeof b.from === 'number');
      if (pay) {
        found = true;
        // una battuta di pagamento sbagliata
        expect(checkBeats(s, next, a, ctx, i + 1, beats.map((b) => (b === pay ? { ...b, amount: b.amount! + 1 } : b)))).toContain('battute: soldi diversi dallo stato');
        expect(checkBeats(s, next, a, ctx, i + 1, [...beats, beats[0]])).toContain('battute: id ripetuti');
      }
      s = next;
    }
    expect(found).toBe(true);
    const view = privateView(s, ctx, 0, 1);
    expect(checkPrivateView(s, ctx, 0, view)).toEqual([]);
    expect(checkPrivateView(s, ctx, 0, { ...view, money: view.money + 5 })).toContain('vista privata: soldi diversi');
    expect(checkPrivateView(s, ctx, 0, privateView(s, ctx, 1, 1))).toContain('vista privata: posto sbagliato');
    expect(checkWorkerResult('forecast', { a: 1 }, { a: 1 })).toEqual([]);
    expect(checkWorkerResult('forecast', { a: 1 }, { a: 2 })).toHaveLength(1);
  });
});
