// Ciclo 3 (L10): tavolo online. L'oste ricarica e riprende il tavolo con la stessa chiave senza
// cambiare i posti; quattro ospiti con ritardi, ordine sbagliato, perdite e rientri; reazioni con
// limite; versioni diverse con chi ha il sito vecchio.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { actingPlayer, chooseBotAction } from '../src/engine';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork, type FakeTransport } from '../src/net/transport';
import { compareVersions, publicSnapshot, RESEND_MS } from '../src/net/continuity';
import { RateLimiter, SAY_BURST, SAY_GAP_MS } from '../src/net/chat';
import { privateView } from '../src/net/privateView';
import { readResume, ResumeWriter, tableRecord, tableSnapshot } from '../src/progression/resume';
import type { StorageLike } from '../src/progression/safeStore';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { CONTENT_VERSION } from '../src/contracts/cycle2';

const ctx = { board, cards };

function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

class Store implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

describe('versioni diverse', () => {
  it('compareVersions dice chi ha il sito vecchio', () => {
    expect(compareVersions({ protocol: 2, content: 3 }, { protocol: 2, content: 3 })).toBe('same');
    expect(compareVersions({ protocol: 3, content: 3 }, { protocol: 2, content: 3 })).toBe('guestOld');
    expect(compareVersions({ protocol: 2, content: 4 }, { protocol: 2, content: 3 })).toBe('guestOld');
    expect(compareVersions({ protocol: 2, content: 3 }, { protocol: 3, content: 3 })).toBe('hostOld');
    expect(compareVersions({ protocol: 2, content: 3 }, { protocol: 2, content: 5 })).toBe('hostOld');
    expect(compareVersions({ protocol: 3, content: 3 }, { protocol: 2, content: 5 })).toBe('incompatible');
    expect(compareVersions({ protocol: 2, content: 3 }, { protocol: 2, content: NaN })).toBe('same');
  });

  it("l'oste chiude con il verdetto: l'ospite sa se deve ricaricare lui", () => {
    const net = new FakeNetwork();
    new HostRoom(net.join('oste'), ctx, 'Ada', null);
    net.flush();
    const old = net.join('vecchio') as FakeTransport;
    const fresh = net.join('nuovo') as FakeTransport;
    const got: Record<string, unknown> = {};
    old.onMessage((m) => (got.vecchio = m));
    fresh.onMessage((m) => (got.nuovo = m));
    old.send({ t: 'hello', v: PROTOCOL_VERSION - 1, name: 'V', look: null, content: CONTENT_VERSION }, 'oste');
    fresh.send({ t: 'hello', v: PROTOCOL_VERSION + 1, name: 'N', look: null, content: CONTENT_VERSION }, 'oste');
    net.flush();
    expect(got.vecchio).toMatchObject({ t: 'bye', key: 'net.version', verdict: 'guestOld' });
    expect(got.nuovo).toMatchObject({ t: 'bye', key: 'net.version', verdict: 'hostOld' });
    // la GuestRoom ricorda il verdetto
    const net2 = new FakeNetwork();
    const host2 = net2.join('oste') as FakeTransport;
    host2.onMessage((m, from) => {
      if (m.t === 'hello') host2.send({ t: 'bye', reason: 'x', key: 'net.version', verdict: 'guestOld' }, from);
    });
    const g = new GuestRoom(net2.join('g'), 'G', null, 'k');
    net2.flush();
    host2.send({ t: 'lobby', members: [], computers: 0 }, 'g');
    net2.flush();
    expect(g.closedVerdict).toBeNull();
    // il bye arriva dopo il lobby (l'oste è già noto)
    host2.send({ t: 'bye', reason: 'x', key: 'net.version', verdict: 'guestOld' }, 'g');
    net2.flush();
    expect(g.closedVerdict).toBe('guestOld');
    expect(g.closed).not.toBe('');
  });
});

describe('reazioni con limite', () => {
  it('RateLimiter: raffica, poi uno ogni tanto', () => {
    const r = new RateLimiter(3, 1000);
    expect([0, 0, 0, 0].map(() => r.allow('a', 0))).toEqual([true, true, true, false]);
    expect(r.retryIn('a', 0)).toBe(1000);
    expect(r.allow('a', 999)).toBe(false);
    expect(r.allow('a', 1000)).toBe(true);
    expect(r.allow('b', 0)).toBe(true);
  });

  it("chi manda troppe reazioni riceve 'rallenta' e il telefono aspetta", () => {
    const net = new FakeNetwork();
    let clock = 0;
    const now = () => clock;
    const host = new HostRoom(net.join('oste'), ctx, 'Ada', null, now);
    const bea = new GuestRoom(net.join('b'), 'Bea', null, 'kb', now);
    net.flush();
    bea.setReady(true);
    net.flush();
    host.start({ maxRounds: 5 }, 1);
    net.flush();
    const said: number[] = [];
    host.onSaid = () => said.push(clock);
    let slow = 0;
    bea.onSlowDown = () => slow++;
    let refused = 0;
    for (let i = 0; i < 40; i++) {
      clock += 200;
      if (!bea.say('ok')) refused++;
      net.flush();
    }
    // in 8 secondi: al massimo la raffica più una ogni 4 secondi, mai due a meno di 1,5 s
    expect(said.length).toBeLessThanOrEqual(SAY_BURST + 2);
    for (let i = 1; i < said.length; i++) expect(said[i] - said[i - 1]).toBeGreaterThanOrEqual(SAY_GAP_MS);
    expect(slow).toBeGreaterThan(0);
    expect(refused).toBeGreaterThan(0);
  });

  it('un dispositivo che inonda il tavolo di messaggi non lo ferma', () => {
    const net = new FakeNetwork();
    const host = new HostRoom(net.join('oste'), ctx, 'Ada', null, () => 0);
    const spam = net.join('spam') as FakeTransport;
    net.flush();
    for (let i = 0; i < 500; i++) spam.send({ t: 'ready', ready: true, name: 'S' + i, look: null }, 'oste');
    net.flush();
    expect(host.dropped).toBeGreaterThan(400);
    const bea = new GuestRoom(net.join('b'), 'Bea', null, 'kb', () => 0);
    net.flush();
    expect(bea.members.length).toBeGreaterThan(0);
  });
});

describe('quattro ospiti, rete difficile, oste che ricarica', () => {
  it('ritardi, ordine sbagliato, perdite, un ospite e l\'oste che ricaricano: tutti finiscono uguali', () => {
    const net = new FakeNetwork();
    let clock = 0;
    const now = () => clock;
    let host = new HostRoom(net.join('oste'), ctx, 'Ada', null, now);
    const names = ['Bea', 'Ciro', 'Dora', 'Elio'];
    const guests = names.map((n, i) => new GuestRoom(net.join(`ospite${i}`), n, null, `chiave${i}`, now));
    net.flush();
    guests.forEach((g) => g.setReady(true));
    net.flush();
    host.start({ maxRounds: 20, secretGoals: true, secretAuctions: true }, 31);
    net.flush();
    const seats = guests.map((g) => g.seat);
    expect(seats).toEqual([1, 2, 3, 4]);
    const store = new Store();
    const w = new ResumeWriter(store, { now, minGapMs: 500, setTimer: () => 0, clearTimer: () => {} });
    const rng = seededRng(5);
    net.fault = () => {
      const r = rng();
      return r < 0.06 ? 'drop' : r < 0.11 ? 'dup' : r < 0.2 ? 'late' : 'ok';
    };
    let reloadedHost = false;
    let reloadedGuest = false;
    for (let steps = 0; host.state!.phase !== 'gameOver' && steps < 40_000; steps++) {
      const who = actingPlayer(host.state!);
      if (who === 0) host.act(chooseBotAction(host.state!, ctx));
      else if (host.isComputerSeat(who)) host.stepComputer();
      else {
        const g = guests.find((x) => x.seat === who && x.connected);
        if (g?.state && actingPlayer(g.state) === who && g.state.eventCount === host.state!.eventCount) g.send(chooseBotAction(g.state, ctx));
      }
      net.flush();
      clock += 700;
      guests.forEach((g) => g.timeLeft());
      host.checkTimer();
      host.resendStale();
      net.flush();
      w.push(tableRecord('online', 'TAVOLO', JSON.parse(JSON.stringify(host.snapshot())), clock));
      // a metà partita un ospite ricarica la pagina (nuovo collegamento, stessa chiave)
      if (!reloadedGuest && host.state!.round >= 5) {
        reloadedGuest = true;
        const i = 2;
        guests[i].leave();
        net.flush();
        guests[i] = new GuestRoom(net.join('ospite2-bis'), 'Dora', null, 'chiave2', now);
        net.flush();
      }
      // più avanti ricarica l'oste: tavolo ripreso dal salvataggio
      if (!reloadedHost && host.state!.round >= 10) {
        reloadedHost = true;
        w.flush();
        const before = JSON.stringify(host.state);
        net.leave('oste');
        net.flush();
        const rec = readResume(store).data!;
        host = new HostRoom(net.join('oste'), ctx, 'Ada', null, now);
        host.restore(tableSnapshot(rec) as never);
        net.flush();
        expect(JSON.stringify(host.state)).toBe(before);
        expect(host.hostSeat).toBe(0);
      }
    }
    expect(reloadedGuest && reloadedHost).toBe(true);
    expect(host.state!.phase).toBe('gameOver');
    net.fault = null;
    for (let i = 0; i < 3; i++) {
      clock += RESEND_MS;
      host.resendStale();
      net.flush();
    }
    // stessi posti di prima, stato e vista privata giusti per tutti
    expect(guests.map((g) => g.seat)).toEqual(seats);
    for (const g of guests) {
      expect(g.state).toEqual(publicSnapshot(host.state!, g.seat));
      expect(g.priv).toEqual(privateView(host.state!, ctx, g.seat!, host.moves));
    }
  }, 120_000);
});
