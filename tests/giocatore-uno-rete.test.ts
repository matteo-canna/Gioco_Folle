// Il giocatore uno al tavolo online e con i telefoni: modificare, togliere, sostituire con il computer.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork } from '../src/net/transport';

const ctx = { board, cards };

function table(names = ['Bea', 'Ciro']) {
  const net = new FakeNetwork();
  const host = new HostRoom(net.join('oste'), ctx, 'Ada', null);
  const guests = names.map((n, i) => new GuestRoom(net.join(`ospite${i}`), n, null, `chiave${i}`));
  net.flush();
  return { net, host, guests };
}

describe('sala d\'attesa: chi crea il tavolo decide', () => {
  it('cambia nome e personaggio di un ospite, che non li sovrascrive più', () => {
    const { net, host, guests } = table();
    expect(host.editMember('ospite0', { name: 'Beatrice', look: { character: 'muratore', color: '', hat: false, cape: false, item: '' } })).toBe(true);
    net.flush();
    const me = guests[0].members.find((m) => m.id === 'ospite0')!;
    expect(me.name).toBe('Beatrice');
    expect(me.byHost).toBe(true);
    expect(me.look?.character).toBe('muratore');
    guests[0].name = 'Bea di nuovo';
    guests[0].setReady(true);
    net.flush();
    const m = host.members.find((x) => x.id === 'ospite0')!;
    expect(m.name).toBe('Beatrice');
    expect(m.ready).toBe(true);
  });

  it('toglie un ospite, che non può rientrare con la stessa chiave', () => {
    const { net, host, guests } = table();
    expect(host.kick('ospite1')).toBe(true);
    net.flush();
    expect(host.members.map((m) => m.name)).toEqual(['Ada', 'Bea']);
    expect(guests[1].closed).toMatch(/tolto/);
    // lo stesso dispositivo riprova: resta fuori
    const again = new GuestRoom(net.join('ospite1-bis'), 'Ciro', null, 'chiave1');
    net.flush();
    expect(host.members).toHaveLength(2);
    expect(again.closed).toMatch(/tolto/);
    expect(host.kick('oste')).toBe(false);
  });
});

describe('a partita iniziata', () => {
  function started() {
    const t = table();
    t.guests.forEach((g) => g.setReady(true));
    t.net.flush();
    t.host.start({ maxRounds: 30 }, 42);
    t.net.flush();
    return t;
  }

  it('il computer prende il posto di un ospite, che da lì guarda soltanto', () => {
    const { net, host, guests } = started();
    expect(host.admin({ type: 'editPlayer', playerId: 2, isBot: true })).toBeNull();
    net.flush();
    expect(guests[1].seat).toBeNull();
    expect(host.isComputerSeat(2)).toBe(true);
    expect(guests[1].state!.players[2].isBot).toBe(true);
    // ritorna persona: il posto è libero per chi rientra
    expect(host.admin({ type: 'editPlayer', playerId: 2, isBot: false })).toBeNull();
    expect(host.offlineSeats()).toContain(2);
  });

  it('toglie un giocatore: proprietà alla banca, il suo dispositivo guarda', () => {
    const { net, host, guests } = started();
    host.state!.ownership['periferia-1'] = { owner: 1, houses: 1, mortgaged: false };
    expect(host.admin({ type: 'removePlayer', playerId: 1 })).toBeNull();
    net.flush();
    expect(host.state!.players[1].left).toBe(true);
    expect(host.state!.ownership['periferia-1']).toBeUndefined();
    expect(guests[0].seat).toBeNull();
    expect(guests[0].state!.players[1].bankrupt).toBe(true);
  });

  it('il posto di chi ha creato il tavolo resta suo, e gli ospiti non possono usare queste mosse', () => {
    const { net, host, guests } = started();
    expect(host.admin({ type: 'removePlayer', playerId: 0 })).not.toBeNull();
    expect(host.admin({ type: 'editPlayer', playerId: 0, isBot: true })).not.toBeNull();
    expect(host.admin({ type: 'editPlayer', playerId: 0, name: 'Adele' })).toBeNull();
    // un ospite prova a togliere un altro: rifiutato anche se fosse il suo turno
    guests[0].send({ type: 'removePlayer', playerId: 2 });
    net.flush();
    expect(host.state!.players[2].bankrupt).toBe(false);
  });

  it('con i telefoni: il posto di un telefono passa al computer e il telefono guarda', () => {
    const net = new FakeNetwork();
    const host = new HostRoom(net.join('oste'), ctx, 'Schermo', null);
    const phone = new GuestRoom(net.join('tel'), 'Bea');
    net.flush();
    const t2 = table();
    t2.guests.forEach((g) => g.setReady(true));
    t2.net.flush();
    const state = t2.host.start({}, 7);
    host.startLocal(structuredClone(state), new Map([['tel', 1]]));
    net.flush();
    expect(phone.seat).toBe(1);
    expect(host.admin({ type: 'editPlayer', playerId: 1, isBot: true })).toBeNull();
    net.flush();
    expect(phone.seat).toBeNull();
    expect(host.phoneSeats?.has(1)).toBe(false);
    // sullo stesso schermo si può togliere anche il primo posto
    expect(host.admin({ type: 'removePlayer', playerId: 0 })).toBeNull();
  });
});
