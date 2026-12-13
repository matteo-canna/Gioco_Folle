import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { actingPlayer, chooseBotAction, seededRng } from '../src/engine';
import type { NetMessage } from '../src/net/protocol';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork } from '../src/net/transport';
import { ACTION_RETRY_MS, leaksSecrets, publicSnapshot, RESEND_MS, SeqWindow, versionCheck } from '../src/net/continuity';
import { PROTOCOL_VERSION } from '../src/net/protocol';
import { CONTENT_VERSION } from '../src/contracts/cycle2';

const ctx = { board, cards };

function table(names = ['Bea', 'Ciro', 'Dora'], rules: Record<string, unknown> = {}, seed = 42) {
  const net = new FakeNetwork();
  let clock = 0;
  const now = () => clock;
  const host = new HostRoom(net.join('oste'), ctx, 'Ada', null, now);
  const guests = names.map((n, i) => new GuestRoom(net.join(`ospite${i}`), n, null, `chiave${i}`, now));
  net.flush();
  guests.forEach((g) => g.setReady(true));
  net.flush();
  host.start({ maxRounds: 25, ...rules }, seed);
  net.flush();
  return { net, host, guests, tick: (ms: number) => (clock += ms) };
}

// Gioca fino alla fine: l'oste muove per sé, ogni ospite decide con lo stato che ha ricevuto.
function play(t: ReturnType<typeof table>, maxSteps = 30_000) {
  let steps = 0;
  while (t.host.state!.phase !== 'gameOver' && steps++ < maxSteps) {
    const who = actingPlayer(t.host.state!);
    if (who === 0) t.host.act(chooseBotAction(t.host.state!, ctx));
    else {
      const g = t.guests.find((x) => x.seat === who)!;
      if (g.state && actingPlayer(g.state) === who && g.state.eventCount === t.host.state!.eventCount) g.send(chooseBotAction(g.state, ctx));
    }
    t.net.flush();
    // passa il tempo: riprovano le mosse senza risposta e l'oste rimanda gli stati non confermati
    t.tick(1000);
    t.guests.forEach((g) => g.timeLeft());
    t.host.checkTimer();
    t.net.flush();
  }
  return steps;
}

describe('continuità online', () => {
  it('la stessa mossa arrivata due volte non si rifà', () => {
    const t = table(['Bea']);
    t.host.act(chooseBotAction(t.host.state!, ctx));
    t.net.flush();
    // tocca a Bea: la sua mossa viene ripetuta dalla rete
    while (actingPlayer(t.host.state!) !== 1) {
      t.host.act(chooseBotAction(t.host.state!, ctx));
      t.net.flush();
    }
    t.net.fault = (from, _to, msg) => (from !== 'oste' && msg.t === 'action' ? 'dup' : 'ok');
    const before = t.host.moves;
    t.guests[0].send(chooseBotAction(t.guests[0].state!, ctx));
    t.net.flush();
    expect(t.host.moves).toBe(before + 1);
    expect(t.guests[0].lastError).toBe('');
  });

  it('una mossa persa si rimanda e arriva una volta sola', () => {
    const t = table(['Bea']);
    while (actingPlayer(t.host.state!) !== 1) {
      t.host.act(chooseBotAction(t.host.state!, ctx));
      t.net.flush();
    }
    let dropped = 0;
    t.net.fault = (from, _to, msg) => (from !== 'oste' && msg.t === 'action' && dropped++ === 0 ? 'drop' : 'ok');
    const before = t.host.moves;
    t.guests[0].send(chooseBotAction(t.guests[0].state!, ctx));
    t.net.flush();
    expect(t.host.moves).toBe(before);
    t.tick(ACTION_RETRY_MS);
    expect(t.guests[0].checkPending()).toBe(true);
    t.net.flush();
    expect(t.host.moves).toBe(before + 1);
  });

  it("uno stato perso si rimanda finché l'ospite non lo conferma", () => {
    const t = table(['Bea']);
    let drop = true;
    t.net.fault = (from, to, msg) => (from === 'oste' && to === 'ospite0' && msg.t === 'state' && drop ? 'drop' : 'ok');
    t.host.act(chooseBotAction(t.host.state!, ctx));
    t.net.flush();
    expect(t.guests[0].state!.eventCount).not.toBe(t.host.state!.eventCount);
    drop = false;
    t.tick(RESEND_MS);
    expect(t.host.resendStale()).toEqual(['ospite0']);
    t.net.flush();
    expect(t.guests[0].state).toEqual(publicSnapshot(t.host.state!, 1));
    // confermato: niente più invii
    t.tick(RESEND_MS);
    expect(t.host.resendStale()).toEqual([]);
  });

  it('uno stato vecchio arrivato dopo uno nuovo si scarta', () => {
    const t = table(['Bea']);
    let n = 0;
    t.net.fault = (from, _to, msg) => (from === 'oste' && msg.t === 'state' && n++ === 0 ? 'late' : 'ok');
    t.host.act(chooseBotAction(t.host.state!, ctx));
    t.host.act(chooseBotAction(t.host.state!, ctx));
    t.net.flush();
    expect(t.guests[0].state).toEqual(publicSnapshot(t.host.state!, 1));
  });

  it('partita intera con perdite, doppioni e ritardi: tutti finiscono con lo stesso stato', () => {
    const t = table(['Bea', 'Ciro', 'Dora'], {}, 7);
    const rng = seededRng(99);
    t.net.fault = () => {
      const r = rng();
      return r < 0.08 ? 'drop' : r < 0.14 ? 'dup' : r < 0.2 ? 'late' : 'ok';
    };
    play(t);
    expect(t.host.state!.phase).toBe('gameOver');
    t.net.fault = null;
    t.tick(RESEND_MS);
    t.host.resendStale();
    t.net.flush();
    for (const g of t.guests) expect(g.state).toEqual(publicSnapshot(t.host.state!, g.seat));
  });

  it('chi si scollega e rientra con la stessa chiave riprende il posto', () => {
    const net = new FakeNetwork();
    const host = new HostRoom(net.join('oste'), ctx, 'Ada', null);
    const bea = new GuestRoom(net.join('b1'), 'Bea', null, 'chiave-bea');
    net.flush();
    bea.setReady(true);
    net.flush();
    host.start({ maxRounds: 10 }, 3);
    net.flush();
    expect(bea.seat).toBe(1);
    bea.leave();
    net.flush();
    expect(host.offlineSeats()).toEqual([1]);
    const again = new GuestRoom(net.join('b2'), 'Bea', null, 'chiave-bea');
    net.flush();
    expect(again.seat).toBe(1);
    expect(again.state).toEqual(publicSnapshot(host.state!, 1));
  });

  it('obiettivi segreti e offerte chiuse degli altri non viaggiano in rete', () => {
    const t = table(['Bea', 'Ciro'], { secretGoals: true, secretAuctions: true }, 11);
    const seen: { to: string; msg: NetMessage }[] = [];
    t.net.fault = (from, to, msg) => {
      if (from === 'oste' && msg.t === 'state') seen.push({ to, msg: JSON.parse(JSON.stringify(msg)) });
      return 'ok';
    };
    play(t, 3000);
    expect(seen.length).toBeGreaterThan(50);
    const seatOf: Record<string, number> = { ospite0: 1, ospite1: 2 };
    for (const { to, msg } of seen) {
      if (msg.t !== 'state') continue;
      // lo stato completo corrispondente non c'è più: si controlla che non ci siano segreti leggibili
      expect(msg.state.seed).toBeUndefined();
      expect(msg.state.rngState).toBeUndefined();
      msg.state.secretGoals?.forEach((g, i) => {
        if (i !== seatOf[to] && g.doneRound === undefined) expect(g.id).toBe('nascosto');
      });
      for (const [k, v] of Object.entries(msg.state.auction?.sealedBids ?? {})) if (Number(k) !== seatOf[to]) expect(v).toBe(0);
    }
    // e sullo stato attuale nessuna fuga per nessun posto
    for (const g of t.guests) expect(leaksSecrets(t.host.state!, g.state!, g.seat)).toEqual([]);
  });

  it('il proprio obiettivo segreto si vede, quello degli altri no', () => {
    const t = table(['Bea'], { secretGoals: true }, 5);
    const full = t.host.state!;
    const mine = publicSnapshot(full, 1);
    expect(mine.secretGoals![1]).toEqual(full.secretGoals![1]);
    expect(mine.secretGoals![0].id).toBe('nascosto');
    expect(leaksSecrets(full, mine, 1)).toEqual([]);
    expect(leaksSecrets(full, full, 1).length).toBeGreaterThan(0);
    // lo stato visto resta giocabile dal motore (stesse carte nei mazzi)
    expect([...mine.decks.sorte].sort()).toEqual([...full.decks.sorte].sort());
  });

  it('controllo delle versioni: protocollo e contenuti', () => {
    expect(versionCheck({ v: PROTOCOL_VERSION, content: CONTENT_VERSION }, { v: PROTOCOL_VERSION, content: CONTENT_VERSION })).toBe('ok');
    expect(versionCheck({ v: PROTOCOL_VERSION, content: CONTENT_VERSION }, { v: PROTOCOL_VERSION })).toBe('ok');
    expect(versionCheck({ v: PROTOCOL_VERSION, content: 1 }, { v: PROTOCOL_VERSION, content: 2 })).toBe('content');
    expect(versionCheck({ v: 2 }, { v: 1 })).toBe('protocol');
    // un ospite con contenuti diversi viene salutato
    const net = new FakeNetwork();
    new HostRoom(net.join('oste'), ctx, 'Ada', null);
    const odd = net.join('strano');
    const got: NetMessage[] = [];
    odd.onMessage((m) => got.push(m));
    net.flush();
    odd.send({ t: 'hello', v: PROTOCOL_VERSION, name: 'X', look: null, content: CONTENT_VERSION + 1 }, 'oste');
    net.flush();
    expect(got.some((m) => m.t === 'bye')).toBe(true);
  });

  it('SeqWindow: conferme fuori ordine e doppioni', () => {
    const w = new SeqWindow();
    expect(w.isDuplicate('a', 1)).toBe(false);
    w.markAction('a', 1);
    expect(w.isDuplicate('a', 1)).toBe(true);
    expect(w.isDuplicate('b', 1)).toBe(false);
    expect(w.ack('a', 5)).toBe(true);
    expect(w.ack('a', 3)).toBe(false);
    expect(w.acknowledged('a')).toBe(5);
    w.sent('a', 0);
    expect(w.stale(['a'], 6, RESEND_MS)).toEqual(['a']);
    expect(w.stale(['a'], 5, RESEND_MS)).toEqual([]);
  });
});
