// Avvisi di pericolo e consiglio del banchiere (src/ui/advice.ts).
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import type { GameContext } from '../src/engine';
import { bankerAdvice, dangerAlerts, MAX_ALERTS } from '../src/ui/advice';
import { setLang, text } from '../src/i18n';
import { indexOf, newGame, own } from './helpers';

const ctx: GameContext = { board, cards };

describe('avvisi di pericolo', () => {
  it('avvisa quando a un avversario manca una sola via ancora in vendita', () => {
    const s = newGame();
    own(s, 'borgo-1', 1);
    own(s, 'borgo-2', 1);
    const alerts = dangerAlerts(s, ctx, 0);
    expect(alerts[0]).toMatchObject({ k: 'alert.closing', p: { name: 'Bruno', group: 'borgo', space: 'borgo-3' } });
    setLang('it');
    expect(text(alerts[0])).toContain('Bruno');
  });

  it('se la via che manca è mia, mi dice di non cederla a poco', () => {
    const s = newGame();
    own(s, 'borgo-1', 1);
    own(s, 'borgo-2', 1);
    own(s, 'borgo-3', 0);
    expect(dangerAlerts(s, ctx, 0)[0]?.k).toBe('alert.youHold');
    // a Bruno invece non si dice niente del suo quartiere
    expect(dangerAlerts(s, ctx, 1).some((a) => a.k === 'alert.closing' || a.k === 'alert.youHold')).toBe(false);
  });

  it('avvisa quando un affitto possibile supera i contanti', () => {
    const s = newGame();
    for (const id of ['mercato-1', 'mercato-2', 'mercato-3']) own(s, id, 1, 5);
    s.players[0].money = 100;
    s.players[0].position = indexOf('mercato-1') - 4;
    const alerts = dangerAlerts(s, ctx, 0);
    expect(alerts.some((a) => a.k === 'alert.rentMax')).toBe(true);
    expect(alerts.length).toBeLessThanOrEqual(MAX_ALERTS);
  });

  it('niente avvisi a inizio partita, durante le aste o a partita finita', () => {
    const s = newGame();
    expect(dangerAlerts(s, ctx, 0)).toEqual([]);
    own(s, 'borgo-1', 1);
    own(s, 'borgo-2', 1);
    expect(dangerAlerts({ ...s, phase: 'auction' }, ctx, 0)).toEqual([]);
    expect(dangerAlerts({ ...s, phase: 'gameOver' }, ctx, 0)).toEqual([]);
  });
});

describe('consiglio del banchiere', () => {
  it('a inizio turno consiglia di lanciare i dadi', () => {
    const a = bankerAdvice(newGame(), ctx);
    expect(a?.action).toEqual({ type: 'roll' });
    expect(a?.what.k).toBe('advice.roll');
    expect(a?.why.length).toBeGreaterThan(0);
  });

  it('consiglia di comprare la via che chiude il quartiere, e dice perché', () => {
    const s = newGame();
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    s.phase = 'buy';
    s.players[0].position = indexOf('borgo-3');
    const a = bankerAdvice(s, ctx)!;
    expect(a.action).toEqual({ type: 'buy' });
    expect(a.what).toMatchObject({ k: 'advice.buy', p: { space: 'borgo-3' } });
    expect(a.why[0]).toMatchObject({ k: 'why.completesGroup', p: { group: 'borgo' } });
  });

  it('non cambia la partita e non rende computer chi gioca', () => {
    const s = newGame();
    s.phase = 'buy';
    s.players[0].position = indexOf('borgo-1');
    const before = JSON.stringify(s);
    bankerAdvice(s, ctx);
    expect(JSON.stringify(s)).toBe(before);
    expect(s.players[0].isBot).toBe(false);
  });

  it('a partita finita non consiglia niente', () => {
    expect(bankerAdvice({ ...newGame(), phase: 'gameOver' }, ctx)).toBeNull();
  });

  it('ogni consiglio ha una frase in tutte le lingue durante partite intere', async () => {
    const { applyAction, chooseBotAction, createGame } = await import('../src/engine');
    const { it: IT } = await import('../src/i18n/it');
    let s = createGame(['A', 'B', 'C'].map((name) => ({ name, isBot: true })), ctx, {}, 3);
    let steps = 0;
    while (s.phase !== 'gameOver' && steps < 1500) {
      const a = bankerAdvice(s, ctx);
      if (a) {
        expect(Object.hasOwn(IT, a.what.k), a.what.k).toBe(true);
        for (const w of a.why) expect(Object.hasOwn(IT, w.k), w.k).toBe(true);
      }
      s = applyAction(s, chooseBotAction(s, ctx), ctx);
      steps++;
    }
  }, 20000);
});

describe('dove ho perso', () => {
  it('trova al massimo 3 scelte da rivedere, in ordine di mossa', async () => {
    const { applyAction, chooseBotAction, createGame, actingPlayer } = await import('../src/engine');
    const { matchLessons, MAX_LESSONS } = await import('../src/ui/advice');
    const { it: IT } = await import('../src/i18n/it');
    // Anna (0) gioca "da persona" con le scelte di un computer facile; gli altri sono normali
    let s = createGame([{ name: 'Anna' }, { name: 'B', isBot: true, bot: { level: 'normale', style: 'equilibrato' } }, { name: 'C', isBot: true, bot: { level: 'normale', style: 'equilibrato' } }], ctx, {}, 11);
    const states = [s];
    const actions = [];
    while (s.phase !== 'gameOver' && actions.length < 2500) {
      const seat = actingPlayer(s);
      const view = seat === 0 ? { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, isBot: true, bot: { level: 'facile' as const, style: 'collezionista' as const } } : p)) } : s;
      const a = chooseBotAction(view, ctx);
      s = applyAction(s, a, ctx);
      actions.push(a);
      states.push(s);
    }
    const lessons = matchLessons(states, actions, ctx, 0);
    expect(lessons.length).toBeGreaterThan(0);
    expect(lessons.length).toBeLessThanOrEqual(MAX_LESSONS);
    expect(lessons.map((l) => l.move)).toEqual([...lessons.map((l) => l.move)].sort((a, b) => a - b));
    for (const l of lessons) {
      for (const m of [l.did, l.better, l.rent, ...l.why]) if (m) expect(Object.hasOwn(IT, m.k), m.k).toBe(true);
      if (l.kind === 'choice') expect(l.did?.k).not.toBe(l.better?.k);
    }
    // i computer non ricevono lezioni sulle loro scelte
    expect(matchLessons(states, actions, ctx, 1).every((l) => l.kind === 'rent')).toBe(true);
  }, 30000);
});
