// Partite online con le regole della campagna (progetti e catene): stesse garanzie della partita
// classica (stesso stato per tutti, niente mosse doppie, rientro con la stessa chiave) anche con
// versamenti nei progetti, scelte delle catene, perdite e ritardi della rete.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { actingPlayer, chooseBotAction, seededRng, type Action, type GameContext } from '../src/engine';
import { checkInvariants, invariantBase } from '../src/analysis/invariants';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork } from '../src/net/transport';
import { publicSnapshot, RESEND_MS } from '../src/net/continuity';

const RULES = { projects: true, chains: true, maxRounds: 18 };

function table(boardId: string, names: string[], seed: number) {
  const ctx: GameContext = { board: boardChoice(boardId).data, cards };
  const net = new FakeNetwork();
  let clock = 0;
  const now = () => clock;
  const host = new HostRoom(net.join('oste'), ctx, 'Ada', null, now, boardId);
  const guests = names.map((n, i) => new GuestRoom(net.join(`ospite${i}`), n, null, `chiave${i}`, now));
  net.flush();
  guests.forEach((g) => g.setReady(true));
  net.flush();
  host.start(RULES, seed);
  net.flush();
  return { ctx, net, host, guests, tick: (ms: number) => (clock += ms) };
}

type Table = ReturnType<typeof table>;

// Ognuno decide con lo stato che ha ricevuto; conta versamenti e scelte delle catene.
function play(t: Table, maxSteps = 40_000, onStep?: (step: number) => void) {
  const seen = { contribute: 0, chain: 0 };
  const count = (a: Action) => {
    if (a.type === 'contributeProject') seen.contribute++;
    if (a.type === 'chooseChain') seen.chain++;
  };
  let steps = 0;
  const base = invariantBase(t.host.state!, t.ctx);
  while (t.host.state!.phase !== 'gameOver' && steps++ < maxSteps) {
    onStep?.(steps);
    const who = actingPlayer(t.host.state!);
    if (who === 0) {
      const a = chooseBotAction(t.host.state!, t.ctx);
      count(a);
      t.host.act(a);
    } else {
      const g = t.guests.find((x) => x.seat === who && x.state);
      if (g?.state && actingPlayer(g.state) === who && g.state.eventCount === t.host.state!.eventCount) {
        const a = chooseBotAction(g.state, t.ctx);
        count(a);
        g.send(a);
      }
    }
    t.net.flush();
    t.tick(1000);
    t.guests.forEach((g) => g.timeLeft());
    t.host.checkTimer();
    t.net.flush();
    expect(checkInvariants(t.host.state!, t.ctx, base)).toEqual([]);
  }
  return seen;
}

function settle(t: Table) {
  t.net.fault = null;
  t.tick(RESEND_MS);
  t.host.resendStale();
  t.net.flush();
}

describe('online con le regole della campagna', () => {
  for (const [boardId, seed] of [['lago', 3], ['alpi', 8], ['venti', 21]] as const) {
    it(`${boardId}: partita intera con perdite, doppioni e ritardi, tutti vedono lo stesso stato`, () => {
      const t = table(boardId, ['Bea', 'Ciro', 'Dora'], seed);
      const rng = seededRng(seed * 7);
      t.net.fault = () => {
        const r = rng();
        return r < 0.08 ? 'drop' : r < 0.14 ? 'dup' : r < 0.2 ? 'late' : 'ok';
      };
      const seen = play(t);
      expect(t.host.state!.phase).toBe('gameOver');
      expect(seen.contribute).toBeGreaterThan(0);
      settle(t);
      for (const g of t.guests) expect(g.state).toEqual(publicSnapshot(t.host.state!, g.seat));
      // i progetti viaggiano interi: progressi, fasi e quote sono gli stessi per tutti
      for (const g of t.guests) expect(g.state!.projects).toEqual(t.host.state!.projects);
      expect(t.host.state!.chains!.total ?? 0).toBeGreaterThanOrEqual(0);
    });
  }

  it('un versamento ripetuto dalla rete si fa una volta sola', () => {
    const t = table('lago', ['Bea'], 5);
    // si gioca finché tocca a Bea a fine turno con un progetto in cui può versare
    let guard = 0;
    while (guard++ < 4000) {
      const s = t.host.state!;
      if (actingPlayer(s) === 1 && s.phase === 'endTurn' && t.guests[0].state?.eventCount === s.eventCount) break;
      if (actingPlayer(s) === 0) t.host.act(chooseBotAction(s, t.ctx));
      else t.guests[0].send(s.phase === 'endTurn' ? { type: 'endTurn' } : chooseBotAction(t.guests[0].state!, t.ctx));
      t.net.flush();
    }
    const s = t.host.state!;
    expect(actingPlayer(s)).toBe(1);
    const before = s.players[1].money;
    t.net.fault = (from, _to, msg) => (from !== 'oste' && msg.t === 'action' ? 'dup' : 'ok');
    t.guests[0].send({ type: 'contributeProject', projectId: 'lago-mercato', amount: 20 });
    t.net.flush();
    expect(t.host.state!.players[1].money).toBe(before - 20);
    expect(t.host.state!.projects!['lago-mercato'].contributors[1]).toBe((s.projects!['lago-mercato'].contributors[1] ?? 0) + 20);
  });

  it('chi si scollega a metà partita e rientra con la stessa chiave ritrova progetti e catene', () => {
    const t = table('venti', ['Bea', 'Ciro'], 13);
    let left = false;
    let back: GuestRoom | null = null;
    play(t, 40_000, (step) => {
      if (step === 30 && !left) {
        left = true;
        t.guests[0].leave();
        t.net.flush();
        expect(t.host.offlineSeats()).toEqual([1]);
      }
      if (step === 80 && !back) {
        back = new GuestRoom(t.net.join('ospite0-bis'), 'Bea', null, 'chiave0', () => 0);
        t.net.flush();
        expect(back.seat).toBe(1);
        expect(back.state).toEqual(publicSnapshot(t.host.state!, 1));
        t.guests[0] = back;
      }
    });
    expect(back).not.toBeNull();
    expect(t.host.state!.phase).toBe('gameOver');
    settle(t);
    for (const g of t.guests) expect(g.state).toEqual(publicSnapshot(t.host.state!, g.seat));
  });
});
