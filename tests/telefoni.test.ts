// Telefoni come telecomandi nella partita sullo stesso schermo (QR nella schermata iniziale).
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { actingPlayer, chooseBotAction, createGame, openRound, type GameState, type PlayerSetup } from '../src/engine';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork } from '../src/net/transport';
import { publicSnapshot } from '../src/net/continuity';

const ctx = { board, cards };

// Ada e Ciro giocano sullo schermo, Bea dal telefono, più un computer. Dora arriva col telefono
// ma non ha un posto (le righe sono piene): guarda soltanto.
function localTable(maxRounds = 25) {
  const net = new FakeNetwork();
  const host = new HostRoom(net.join('schermo'), ctx, 'Schermo', null);
  const bea = new GuestRoom(net.join('tel-bea'), 'Bea', null, 'chiave-bea');
  const dora = new GuestRoom(net.join('tel-dora'), 'Dora', null, 'chiave-dora');
  net.flush();
  const players: PlayerSetup[] = [
    { name: 'Ada' },
    { name: 'Bea' },
    { name: 'Computer', isBot: true, bot: { level: 'normale', style: 'equilibrato' } },
    { name: 'Ciro' },
  ];
  const state = openRound(createGame(players, ctx, { maxRounds }, 7), ctx);
  host.startLocal(state, new Map([['tel-bea', 1]]));
  net.flush();
  return { net, host, bea, dora };
}

// Una mossa da chi deve farla: schermo, telefono o computer.
function step(t: ReturnType<typeof localTable>): void {
  const s = t.host.state!;
  const who = actingPlayer(s);
  if (t.host.isComputerSeat(who)) expect(t.host.stepComputer()).toBe(true);
  else if (who === 1 && t.bea.seat === 1 && t.bea.connected) t.bea.send(chooseBotAction(t.bea.state!, ctx));
  else expect(t.host.act(chooseBotAction(s, ctx))).toBeNull();
  t.net.flush();
}

describe('telefoni collegati col QR', () => {
  it('il telefono prende il suo posto, chi non ha posto guarda soltanto', () => {
    const { host, bea, dora } = localTable();
    expect(bea.seat).toBe(1);
    expect(dora.seat).toBeNull();
    expect(dora.state).not.toBeNull();
    expect(host.isComputerSeat(2)).toBe(true);
    expect(host.isComputerSeat(1)).toBe(false);
    // nessuno è "scollegato": i posti senza telefono li gioca lo schermo
    expect(host.offlineSeats()).toEqual([]);
  });

  it('lo schermo gioca i suoi posti, il telefono il suo, fino alla fine', () => {
    const t = localTable();
    const seen = new Set<number>();
    for (let n = 0; t.host.state!.phase !== 'gameOver' && n < 30_000; n++) {
      const who = actingPlayer(t.host.state!);
      seen.add(who);
      // lo schermo usa il posto di chi è di turno se è suo, altrimenti il primo dei suoi
      if (who === 0 || who === 3) expect(t.host.screenSeat()).toBe(who);
      else expect(t.host.screenSeat()).toBe(0);
      step(t);
      expect(t.bea.lastError).toBe('');
    }
    expect(t.host.state!.phase).toBe('gameOver');
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    expect(t.bea.state).toEqual(publicSnapshot(t.host.state!, 1));
  });

  it('quando tocca al telefono lo schermo non può muovere al suo posto', () => {
    const t = localTable();
    while (actingPlayer(t.host.state!) !== 1) step(t);
    expect(t.host.act({ type: 'roll' })?.k).toBe('net.notYourTurn');
    t.bea.send({ type: 'roll' });
    t.net.flush();
    expect(t.bea.lastError).toBe('');
  });

  it('un telefono scollegato si gioca dallo schermo, e al ritorno riprende il posto', () => {
    const t = localTable();
    t.net.leave('tel-bea');
    t.net.flush();
    expect(t.host.offlineSeats()).toEqual([1]);
    // non passa al computer: lo gioca lo schermo
    expect(t.host.isComputerSeat(1)).toBe(false);
    while (actingPlayer(t.host.state!) !== 1) step(t);
    expect(t.host.screenSeat()).toBe(1);
    expect(t.host.act(chooseBotAction(t.host.state!, ctx))).toBeNull();
    // stessa chiave (pagina ricaricata): stesso posto
    const back = new GuestRoom(t.net.join('tel-bea-2'), 'Bea', null, 'chiave-bea');
    t.net.flush();
    expect(back.seat).toBe(1);
    expect(t.host.offlineSeats()).toEqual([]);
  });

  it('un dispositivo nuovo a partita iniziata non prende i posti dello schermo', () => {
    const t = localTable();
    const other = new GuestRoom(t.net.join('estraneo'), 'Ugo', null, 'chiave-ugo');
    t.net.flush();
    expect(other.seat).toBeNull();
    expect(t.host.screenSeat()).toBe(0);
  });

  it('dopo una ricarica dello schermo il tavolo resta "sullo stesso schermo"', () => {
    const t = localTable();
    step(t);
    const snap = JSON.parse(JSON.stringify(t.host.snapshot()));
    expect(snap.phoneSeats).toEqual([1]);
    const net = new FakeNetwork();
    const again = new HostRoom(net.join('schermo'), ctx, 'Schermo', null);
    again.restore(snap);
    expect(again.isComputerSeat(3)).toBe(false);
    expect(again.offlineSeats()).toEqual([1]);
    const bea = new GuestRoom(net.join('tel-bea'), 'Bea', null, 'chiave-bea');
    net.flush();
    expect(bea.seat).toBe(1);
  });

  it('nella rivincita le persone dello schermo restano persone', () => {
    const t = localTable(3);
    for (let n = 0; t.host.state!.phase !== 'gameOver' && n < 30_000; n++) step(t);
    expect(t.host.proposeRematch(99)).toBe(true);
    t.net.flush();
    t.bea.replyRematch(true);
    t.net.flush();
    const s: GameState = t.host.state!;
    expect(s.phase).not.toBe('gameOver');
    const byName = (n: string) => s.players.find((p) => p.name === n)!;
    expect(byName('Ada').isBot).toBeFalsy();
    expect(byName('Ciro').isBot).toBeFalsy();
    expect(byName('Computer').isBot).toBe(true);
    expect(t.bea.seat).toBe(byName('Bea').id);
    expect(t.host.offlineSeats()).toEqual([]);
    expect(t.host.isComputerSeat(byName('Ciro').id)).toBe(false);
  });
});

describe('righe della schermata iniziale e QR', async () => {
  const { seatsFromRows, phoneLink, qrSvg, PUBLIC_URL } = await import('../src/ui/phones');
  it('ogni telefono va al posto della sua riga, contando solo le righe con un nome', () => {
    const rows = new Map([['tel-a', 2], ['tel-b', 4], ['tel-c', 9]]);
    expect([...seatsFromRows(['Ada', '', 'Bea', 'Ciro', 'Dora', '', '', '', '', 'Ugo'], rows, 8)]).toEqual([
      ['tel-a', 1],
      ['tel-b', 3],
    ]);
  });
  it("nell'app per Mac il QR porta al sito pubblico", () => {
    expect(phoneLink('ABC234', true)).toBe(`${PUBLIC_URL}#tavolo=ABC234`);
    expect(qrSvg(phoneLink('ABC234', true))).toMatch(/^<svg/);
  });
});
