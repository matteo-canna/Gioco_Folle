// Prove del cambio d'oste sicuro (B1):
// l'oste scompare e non torna, due candidati reclamano insieme, l'oste originale torna tardi
// (niente due partite parallele), segreti protetti senza fughe, pacchetti persi/duplicati,
// e via d'uscita locale contro i computer.
import { describe, expect, it, vi } from 'vitest';
import { board, cards } from '../src/data';
import { actingPlayer, applyAction, chooseBotAction, createGame, openRound, SECRET_GOAL_IDS } from '../src/engine';
import { tableRecord, tableSnapshot } from '../src/progression/resume';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork, type FakeTransport } from '../src/net/transport';
import { HIDDEN_GOAL, leaksSecrets, publicSnapshot } from '../src/net/continuity';
import { CLAIM_WINDOW_MS, compareClaims, detachToLocalState, HOST_TAKEOVER_MS, type TakeoverPayload } from '../src/net/failover';

const ctx = { board, cards };

function startOnlineMatch(names = ['Bea', 'Ciro', 'Dora'], rules: Record<string, unknown> = {}, seed = 42) {
  const net = new FakeNetwork();
  let clock = 0;
  const now = () => clock;
  const host = new HostRoom(net.join('oste'), ctx, 'Ada', null, now);
  const guests = names.map((n, i) => new GuestRoom(net.join(`ospite${i}`), n, null, `chiave${i}`, now));
  net.flush();
  guests.forEach((g) => g.setReady(true));
  net.flush();
  host.start({ maxRounds: 15, ...rules }, seed);
  net.flush();
  return { net, host, guests, now, tick: (ms: number) => (clock += ms) };
}

function wireTakeover(
  guests: GuestRoom[],
  now: () => number,
  seed = 777,
): { promoted: { host: HostRoom; guest: GuestRoom }[] } {
  const promoted: { host: HostRoom; guest: GuestRoom }[] = [];
  for (const g of guests) {
    g.onTakeover = (payload: TakeoverPayload) => {
      g.detach();
      const nextHost = new HostRoom(g.transport, ctx, g.name, g.look, now, payload.boardId);
      nextHost.takeover({ ...payload, seed });
      promoted.push({ host: nextHost, guest: g });
    };
  }
  return { promoted };
}

describe('cambio d\'oste sicuro (B1)', () => {
  it('compareClaims sceglie sempre lo stesso vincitore (epoca, mosse, posto, id)', () => {
    const a = { epoch: 1, seat: 2, moves: 10, peerId: 'p2' };
    const b = { epoch: 1, seat: 1, moves: 10, peerId: 'p1' };
    // A parità di epoca e mosse vince il posto più basso
    expect(compareClaims(b, a)).toBeGreaterThan(0);
    expect(compareClaims(a, b)).toBeLessThan(0);
    // Chi ha visto più mosse batte il posto più basso
    const fresher = { epoch: 1, seat: 3, moves: 12, peerId: 'p3' };
    expect(compareClaims(fresher, b)).toBeGreaterThan(0);
    // Epoca più alta vince sempre
    const newerEpoch = { epoch: 2, seat: 4, moves: 1, peerId: 'p4' };
    expect(compareClaims(newerEpoch, fresher)).toBeGreaterThan(0);
  });

  it('l\'oste scompare per sempre: un ospite prende la guida e la partita arriva fino in fondo', () => {
    const t = startOnlineMatch(['Bea', 'Ciro', 'Dora'], { maxRounds: 8 }, 12);
    const { promoted } = wireTakeover(t.guests, t.now, 901);

    // Qualche mossa prima che l'oste sparisca
    for (let i = 0; i < 6 && t.host.state!.phase !== 'gameOver'; i++) {
      const who = actingPlayer(t.host.state!);
      if (who === 0) t.host.act(chooseBotAction(t.host.state!, ctx));
      else {
        const g = t.guests.find((x) => x.seat === who)!;
        g.send(chooseBotAction(g.state!, ctx));
      }
      t.net.flush();
    }

    // L'oste sparisce senza chiudere il tavolo (es. browser chiuso o rete caduta)
    t.net.leave('oste');
    t.net.flush();
    expect(t.guests.every((g) => !g.connected)).toBe(true);

    // Dopo l'attesa scatta l'elezione automatica e poi la finestra si chiude
    t.tick(HOST_TAKEOVER_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();
    t.tick(CLAIM_WINDOW_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    expect(promoted).toHaveLength(1);
    const newHost = promoted[0].host;
    expect(newHost.hostSeat).toBe(1);
    expect(newHost.epoch).toBe(1);

    const remainingGuests = t.guests.filter((g) => g !== promoted[0].guest);
    expect(remainingGuests.every((g) => g.connected && g.epoch === 1)).toBe(true);
    expect(remainingGuests.map((g) => g.seat).sort()).toEqual([2, 3]);
    // Il posto 0 (vecchio oste) ora è offline e giocato dal computer
    expect(newHost.offlineSeats()).toEqual([0]);
    expect(newHost.isComputerSeat(0)).toBe(true);

    // La partita prosegue regolarmente fino al gameOver con tutti allineati
    let steps = 0;
    while (newHost.state!.phase !== 'gameOver' && steps++ < 15_000) {
      const who = actingPlayer(newHost.state!);
      if (who === newHost.hostSeat) newHost.act(chooseBotAction(newHost.state!, ctx));
      else if (newHost.isComputerSeat(who)) newHost.stepComputer();
      else {
        const g = remainingGuests.find((x) => x.seat === who)!;
        g.send(chooseBotAction(g.state!, ctx));
      }
      t.net.flush();
    }
    expect(newHost.state!.phase).toBe('gameOver');
    for (const g of remainingGuests) {
      expect(g.state).toEqual(publicSnapshot(newHost.state!, g.seat));
    }
  });

  it('due candidati reclamano nello stesso istante: vince uno solo (chi ha più mosse, poi posto più basso)', () => {
    const t = startOnlineMatch(['Bea', 'Ciro'], { maxRounds: 10 }, 22);
    const { promoted } = wireTakeover(t.guests, t.now, 902);

    // Droppiamo l'ultimo stato solo verso Bea così Ciro ha visto una mossa in più
    t.net.fault = (from, to, msg) => (from === 'oste' && to === 'ospite0' && msg.t === 'state' ? 'drop' : 'ok');
    t.host.act(chooseBotAction(t.host.state!, ctx));
    t.net.flush();
    t.net.fault = null;

    t.net.leave('oste');
    t.net.flush();

    // Entrambi reclamano nello stesso millisecondo
    expect(t.guests[0].requestTakeover()).toBe(true);
    expect(t.guests[1].requestTakeover()).toBe(true);
    t.net.flush();

    t.tick(CLAIM_WINDOW_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    // Vince Ciro (posto 2) perché ha visto una mossa in più di Bea (posto 1)
    expect(promoted).toHaveLength(1);
    expect(promoted[0].host.hostSeat).toBe(2);
    expect(t.guests[0].connected).toBe(true);
    expect(t.guests[0].seat).toBe(1);
    expect(t.guests[0].epoch).toBe(1);
  });

  it('l\'oste originale torna tardi: nessuna partita parallela, il vecchio oste cede la guida', () => {
    const t = startOnlineMatch(['Bea', 'Ciro'], { maxRounds: 10 }, 33);
    const { promoted } = wireTakeover(t.guests, t.now, 903);
    const oldSnap = t.host.snapshot()!;

    // L'oste originale sparisce
    t.net.leave('oste');
    t.net.flush();

    // Bea prende la guida con epoch 1 e manda avanti la partita
    t.tick(HOST_TAKEOVER_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();
    t.tick(CLAIM_WINDOW_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    const newHost = promoted[0].host;
    const ciro = t.guests[1];
    expect(newHost.epoch).toBe(1);
    expect(ciro.epoch).toBe(1);

    // Il vecchio oste ricarica la pagina tardi e rientra con lo snapshot vecchio (epoch 0)
    const lateOldHost = new HostRoom(t.net.join('oste-tardi'), ctx, 'Ada', null, t.now);
    const onDemoted = vi.fn();
    lateOldHost.onDemoted = onDemoted;
    lateOldHost.restore(oldSnap);
    t.net.flush();

    // Il vecchio oste riceve la presenza di epoca 1 e cede subito la guida
    expect(onDemoted).toHaveBeenCalledTimes(1);
    expect(onDemoted.mock.calls[0][1]).toBe(1);
    // Ciro continua a seguire solo il nuovo oste (epoca 1), mai lo stato vecchio
    expect(ciro.epoch).toBe(1);
    expect(ciro.state).toEqual(publicSnapshot(newHost.state!, ciro.seat));
  });

  it('obiettivi segreti e mazzi: i segreti propri si conservano, nessuna fuga verso gli altri', () => {
    const t = startOnlineMatch(['Bea', 'Ciro', 'Dora'], { maxRounds: 12, secretGoals: true, secretAuctions: true }, 44);
    const { promoted } = wireTakeover(t.guests, t.now, 904);

    // Ricordiamo gli obiettivi segreti originali di ciascun ospite
    const origGoals = t.host.state!.secretGoals!.map((g) => g.id);
    expect(t.guests[0].state!.secretGoals![1].id).toBe(origGoals[1]);
    expect(t.guests[1].state!.secretGoals![2].id).toBe(origGoals[2]);
    expect(t.guests[2].state!.secretGoals![3].id).toBe(origGoals[3]);

    // L'oste sparisce e Bea (posto 1) prende la guida
    t.net.leave('oste');
    t.net.flush();
    t.tick(HOST_TAKEOVER_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();
    t.tick(CLAIM_WINDOW_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    const newHost = promoted[0].host;
    const state = newHost.state!;
    // Bea, Ciro e Dora conservano il proprio obiettivo segreto originale
    expect(state.secretGoals![1].id).toBe(origGoals[1]);
    expect(state.secretGoals![2].id).toBe(origGoals[2]);
    expect(state.secretGoals![3].id).toBe(origGoals[3]);
    // Anche il posto assente (0) ha un obiettivo valido (mai 'nascosto')
    expect(state.secretGoals![0].id).not.toBe(HIDDEN_GOAL);
    expect((SECRET_GOAL_IDS as readonly string[]).includes(state.secretGoals![0].id)).toBe(true);
    // I mazzi sono rimescolati e il seme è stato rigenerato
    expect(state.seed).toBe(904);
    expect(state.decks.sorte.join()).not.toBe([...state.decks.sorte].sort().join());

    // Nessuna fuga di segreti verso nessun ospite connesso
    for (const g of [t.guests[1], t.guests[2]]) {
      expect(leaksSecrets(state, g.state!, g.seat)).toEqual([]);
    }
  });

  it('messaggi persi e duplicati durante il cambio d\'oste convergono comunque a un solo oste', () => {
    const t = startOnlineMatch(['Bea', 'Ciro', 'Dora'], { maxRounds: 8 }, 55);
    const { promoted } = wireTakeover(t.guests, t.now, 905);

    t.net.leave('oste');
    t.net.flush();

    // Perdiamo il primo claimHost di Bea e duplichiamo gli altri: il reinvio a metà finestra recupera
    let droppedFirst = false;
    t.net.fault = (from, _to, msg) => {
      if (msg.t === 'claimHost' && from === 'ospite0' && !droppedFirst) {
        droppedFirst = true;
        return 'drop';
      }
      if (msg.t === 'claimHost') return 'dup';
      return 'ok';
    };

    t.tick(HOST_TAKEOVER_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    // A metà finestra parte il reinvio
    t.tick(Math.floor(CLAIM_WINDOW_MS / 2));
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    t.net.fault = null;
    t.tick(CLAIM_WINDOW_MS);
    t.guests.forEach((g) => g.checkFailover());
    t.net.flush();

    expect(promoted).toHaveLength(1);
    expect(promoted[0].host.hostSeat).toBe(1);
    expect(t.guests[1].connected && t.guests[2].connected).toBe(true);
  });

  it('via d\'uscita locale: salva e continua contro i computer senza segreti rotti', () => {
    const t = startOnlineMatch(['Bea', 'Ciro'], { maxRounds: 6, secretGoals: true }, 66);
    const beaSnap = t.guests[0].state!;
    const local = detachToLocalState(beaSnap, ctx, 1, 906);

    expect(local.players[1].isBot).toBe(false);
    expect(local.players[0].isBot).toBe(true);
    expect(local.players[2].isBot).toBe(true);
    expect(local.secretGoals!.every((g) => (g.id as string) !== HIDDEN_GOAL)).toBe(true);
    expect(local.seed).toBe(906);

    // Giocabile fino in fondo offline
    let s = local;
    let steps = 0;
    while (s.phase !== 'gameOver' && steps++ < 5000) {
      s = applyAction(s, chooseBotAction(s, ctx), ctx);
    }
    expect(s.phase).toBe('gameOver');
  });

  // Revisione: casi in cui la guida NON deve passare di mano, segreti e ricarica della pagina.
  function elect(t: ReturnType<typeof startOnlineMatch>, guests = t.guests): void {
    t.tick(HOST_TAKEOVER_MS);
    guests.forEach((g) => g.checkFailover());
    t.net.flush();
    t.tick(CLAIM_WINDOW_MS);
    guests.forEach((g) => g.checkFailover());
    t.net.flush();
  }

  it('chi perde solo la propria rete (telefono bloccato) non ruba il tavolo agli altri', () => {
    const t = startOnlineMatch(['Bea', 'Ciro', 'Dora'], { maxRounds: 10 }, 71);
    const { promoted } = wireTakeover(t.guests, t.now, 907);
    const bea = t.guests[0];
    // per Bea spariscono tutti, ma l'oste e gli altri continuano a giocare
    for (const id of ['oste', 'ospite1', 'ospite2']) (bea.transport as FakeTransport).emitLeave(id);
    t.net.fault = (from, to) => (from === 'ospite0' || to === 'ospite0' ? 'drop' : 'ok');
    elect(t, [bea]);
    elect(t, [bea]);
    expect(promoted).toHaveLength(0);
    expect(bea.canTakeover).toBe(false);
    // da soli si può comunque continuare sul proprio dispositivo
    expect(bea.hostGone).toBe(true);
    // la rete torna: Bea ritrova il suo posto dall'oste di sempre
    t.net.fault = null;
    (bea.transport as FakeTransport).emitJoin('oste');
    t.net.flush();
    expect(bea.connected).toBe(true);
    expect(bea.seat).toBe(1);
    expect(t.host.epoch).toBe(0);
  });

  it('chi perde solo il collegamento con l\'oste viene fermato da chi lo vede ancora', () => {
    const t = startOnlineMatch(['Bea', 'Ciro', 'Dora'], { maxRounds: 10 }, 72);
    const { promoted } = wireTakeover(t.guests, t.now, 908);
    const bea = t.guests[0];
    (bea.transport as FakeTransport).emitLeave('oste');
    t.net.fault = (from, to) => ([from, to].includes('oste') && [from, to].includes('ospite0') ? 'drop' : 'ok');
    expect(bea.requestTakeover()).toBe(true);
    t.net.flush();
    elect(t);
    expect(promoted).toHaveLength(0);
    expect(t.guests[1].connected && t.guests[2].connected).toBe(true);
    expect(t.guests[1].epoch).toBe(0);
  });

  it('coi telefoni del QR nessun telefono può prendere la partita allo schermo', () => {
    const net = new FakeNetwork();
    let clock = 0;
    const now = () => clock;
    const host = new HostRoom(net.join('schermo'), ctx, 'Ada', null, now);
    const phones = ['Bea', 'Ciro'].map((n, i) => new GuestRoom(net.join(`tel${i}`), n, null, `k${i}`, now));
    net.flush();
    const demoted = vi.fn();
    host.onDemoted = demoted;
    const state = openRound(createGame(['Ada', 'Bea', 'Ciro'].map((name) => ({ name, isBot: false })), ctx, {}, 5), ctx);
    host.startLocal(state, new Map([['tel0', 1], ['tel1', 2]]));
    net.flush();
    const taken = vi.fn();
    for (const p of phones) {
      p.onTakeover = taken;
      (p.transport as FakeTransport).emitLeave('schermo');
      expect(p.canTakeover).toBe(false);
      expect(p.requestTakeover()).toBe(false);
    }
    clock += HOST_TAKEOVER_MS + CLAIM_WINDOW_MS;
    phones.forEach((p) => p.checkFailover());
    net.flush();
    expect(taken).not.toHaveBeenCalled();
    // anche un messaggio falso non toglie la partita allo schermo
    phones[0].transport.send({ t: 'presence', offline: [], away: [], limitMs: null, epoch: 9, hostSeat: 1 });
    net.flush();
    expect(demoted).not.toHaveBeenCalled();
    expect(host.act({ type: 'roll' })).toBeNull();
  });

  it('i segreti viaggiano solo verso il nuovo oste, mai verso gli altri ospiti', () => {
    const t = startOnlineMatch(['Bea', 'Ciro', 'Dora'], { secretGoals: true }, 73);
    wireTakeover(t.guests, t.now, 909);
    const sentTo: string[] = [];
    t.net.fault = (_from, to, msg) => {
      if (msg.t === 'hello' && msg.mySecret) sentTo.push(to);
      return 'ok';
    };
    t.net.leave('oste');
    t.net.flush();
    // mentre si aspetta, gli ospiti si ripresentano a tutti
    t.tick(5000);
    t.guests.forEach((g) => g.checkPending());
    t.net.flush();
    expect(sentTo).toEqual([]);
    elect(t);
    expect(sentTo.length).toBeGreaterThan(0);
    expect([...new Set(sentTo)]).toEqual(['ospite0']);
  });

  it('se chi ha creato il tavolo chiude la pagina gli altri possono continuare, e se torna si riparte', () => {
    const t = startOnlineMatch(['Bea', 'Ciro'], { maxRounds: 10 }, 74);
    const { promoted } = wireTakeover(t.guests, t.now, 910);
    const snap = t.host.snapshot()!;
    t.host.close();
    t.net.flush();
    expect(t.guests[0].closed).toContain('chiuso');
    expect(t.guests[0].canTakeover).toBe(true);
    // torna prima dell'elezione: il tavolo non è più "chiuso"
    const back = new HostRoom(t.net.join('oste-2'), ctx, 'Ada', null, t.now);
    back.restore(snap);
    t.net.flush();
    expect(t.guests.every((g) => g.connected && g.closed === '')).toBe(true);
    // chiude di nuovo e non torna: si elegge un nuovo oste
    back.close();
    t.net.flush();
    elect(t);
    expect(promoted).toHaveLength(1);
    expect(t.guests[1].connected).toBe(true);
    expect(t.guests[1].closed).toBe('');
  });

  it('chi ha preso la guida e ricarica la pagina resta il tavolo valido (anche dalla copia di ripresa)', () => {
    const t = startOnlineMatch(['Bea', 'Ciro'], { maxRounds: 10 }, 75);
    const { promoted } = wireTakeover(t.guests, t.now, 911);
    t.net.leave('oste');
    t.net.flush();
    elect(t);
    const rec = tableRecord('online', 'ABC234', promoted[0].host.snapshot()!, 1);
    const snap = tableSnapshot(JSON.parse(JSON.stringify(rec)))!;
    expect(snap.epoch).toBe(1);
    t.net.leave('ospite0');
    t.net.flush();
    const again = new HostRoom(t.net.join('ospite0-bis'), ctx, 'Bea', null, t.now);
    again.restore(snap);
    t.net.flush();
    expect(t.guests[1].connected).toBe(true);
    expect(t.guests[1].state).toEqual(publicSnapshot(again.state!, 2));
  });
});
