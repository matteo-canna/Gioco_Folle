// Ciclo 3 (L7): vista privata dei telefoni. 50 partite simulate sullo stesso schermo con tre
// telefoni seduti e uno che guarda soltanto: ogni vista privata arriva solo al telefono del suo
// posto, nessun segreto arriva agli altri posti né a chi guarda, gli stati restano senza segreti.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { actingPlayer, chooseBotAction, createGame, openRound, type GameContext, type GameRules, type GameState, type PlayerSetup } from '../src/engine';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork } from '../src/net/transport';
import { leaksSecrets } from '../src/net/continuity';
import { cleanPrivateView, isPrivateFor, leaksPrivate, privateView, screenHides, SEAT_ONLY } from '../src/net/privateView';
import type { PrivateSeatView } from '../src/contracts/cycle3';
import type { NetMessage } from '../src/net/protocol';

const RULES: Partial<GameRules>[] = [
  { secretGoals: true, secretAuctions: true },
  { projects: true, chains: true, secretGoals: true },
  { loans: true, secretAuctions: true, mortgageChoice: true },
  {},
  { chains: true, secretAuctions: true, secretGoals: true, fastAuctions: true },
];

// Seduti: 0 schermo, 1 2 4 telefoni, 3 computer. "tel-guarda" guarda soltanto.
function table(g: number) {
  const city = ['lago', 'alpi', 'venti'][g % 3];
  const ctx: GameContext = { board: boardChoice(city).data, cards };
  const net = new FakeNetwork();
  const sent: { to: string; msg: NetMessage; full: GameState | null }[] = [];
  let host: HostRoom | null = null;
  net.fault = (from, to, msg) => {
    if (from === 'schermo') sent.push({ to, msg, full: host?.state ? structuredClone(host.state) : null });
    return 'ok';
  };
  host = new HostRoom(net.join('schermo'), ctx, 'Schermo', null);
  host.privateExtras = (s, seat) => (actingPlayer(s) === seat ? { advice: { k: 'why.raiseMoney' } } : {});
  const phones = new Map<number, GuestRoom>([
    [1, new GuestRoom(net.join('tel-1'), 'Bea', null, 'k1')],
    [2, new GuestRoom(net.join('tel-2'), 'Ciro', null, 'k2')],
    [4, new GuestRoom(net.join('tel-4'), 'Dora', null, 'k4')],
  ]);
  const watcher = new GuestRoom(net.join('tel-guarda'), 'Eva', null, 'k5');
  net.flush();
  const players: PlayerSetup[] = [
    { name: 'Ada' },
    { name: 'Bea' },
    { name: 'Ciro' },
    { name: 'Computer', isBot: true, bot: { level: 'normale', style: 'equilibrato' } },
    { name: 'Dora' },
  ];
  const state = openRound(createGame(players, ctx, { maxRounds: 8, ...RULES[g % RULES.length] }, 900 + g), ctx);
  host.startLocal(
    state,
    new Map([
      ['tel-1', 1],
      ['tel-2', 2],
      ['tel-4', 4],
    ]),
  );
  net.flush();
  return { ctx, net, host, phones, watcher, sent };
}

const seatOfPeer: Record<string, number | null> = { 'tel-1': 1, 'tel-2': 2, 'tel-4': 4, 'tel-guarda': null };

describe('vista privata dei telefoni', () => {
  it('50 partite con 3 telefoni: nessun segreto a chi non deve vederlo', () => {
    let privates = 0;
    let withGoal = 0;
    let withAdvice = 0;
    let withBid = 0;
    let withChains = 0;
    for (let g = 0; g < 50; g++) {
      const t = table(g);
      for (let n = 0; t.host.state!.phase !== 'gameOver' && n < 4000; n++) {
        const s = t.host.state!;
        const who = actingPlayer(s);
        const phone = t.phones.get(who);
        if (t.host.isComputerSeat(who)) t.host.stepComputer();
        else if (phone) phone.send(chooseBotAction(phone.state!, t.ctx));
        else t.host.act(chooseBotAction(s, t.ctx));
        t.net.flush();
      }
      for (const { to, msg, full } of t.sent) {
        const viewer = seatOfPeer[to];
        expect(viewer).not.toBeUndefined();
        if (msg.t === 'state' && full) expect(leaksSecrets(full, msg.state, viewer)).toEqual([]);
        const view = msg.t === 'private' ? msg.view : msg.t === 'state' ? msg.priv : undefined;
        if (msg.t === 'state' && viewer === null) expect(msg.priv).toBeUndefined();
        if (!view) continue;
        privates++;
        // solo al telefono del posto, mai a chi guarda
        expect(viewer).toBe(view.seat);
        expect(leaksPrivate(view, viewer)).toEqual([]);
        if (view.secretGoal) withGoal++;
        if (view.advice) withAdvice++;
        if (view.sealedBid !== null) withBid++;
        if (view.chains.length) withChains++;
        // uguale a quella calcolata sullo stato completo dell'oste
        expect(view).toEqual(privateView(full!, t.ctx, view.seat, view.n, actingPlayer(full!) === view.seat ? { advice: { k: 'why.raiseMoney' } } : {}));
      }
      // ogni telefono ha la vista del suo posto, aggiornata all'ultimo stato
      for (const [seat, phone] of t.phones) {
        expect(phone.priv?.seat).toBe(seat);
        expect(phone.priv).toEqual(privateView(t.host.state!, t.ctx, seat, t.host.moves, actingPlayer(t.host.state!) === seat ? { advice: { k: 'why.raiseMoney' } } : {}));
      }
      expect(t.watcher.priv).toBeNull();
      expect(t.sent.some((x) => x.to === 'tel-guarda' && (x.msg.t === 'private' || (x.msg.t === 'state' && x.msg.priv)))).toBe(false);
    }
    expect(privates).toBeGreaterThan(1000);
    expect(withGoal).toBeGreaterThan(0);
    expect(withAdvice).toBeGreaterThan(0);
    expect(withBid).toBeGreaterThan(0);
    expect(withChains).toBeGreaterThan(0);
  }, 120_000);

  it('cosa è privato e per chi', () => {
    for (const f of SEAT_ONLY) {
      expect(isPrivateFor(f, 1, 1, [1])).toBe(false);
      expect(isPrivateFor(f, 1, 2, [1])).toBe(true);
      // schermo condiviso: nascosto solo per i posti con telefono
      expect(isPrivateFor(f, 1, null, [1])).toBe(true);
      expect(isPrivateFor(f, 0, null, [1])).toBe(false);
    }
    for (const f of ['money', 'properties', 'jailCards', 'trades'] as const) expect(isPrivateFor(f, 1, 2, [1])).toBe(false);
    const t = table(0);
    expect(screenHides(t.host.state!, [1, 2, 3, 4])).toEqual({ 1: SEAT_ONLY, 2: SEAT_ONLY, 4: SEAT_ONLY });
  });

  it('il telefono scarta viste di altri posti, malformate o vecchie', () => {
    const t = table(1);
    const phone = t.phones.get(1)!;
    const good = phone.priv!;
    expect(cleanPrivateView({ ...good, seat: 2 }, 1)).toBeNull();
    expect(cleanPrivateView(good, null)).toBeNull();
    expect(cleanPrivateView({ seat: 1 }, 1)).toBeNull();
    expect(cleanPrivateView('x', 1)).toBeNull();
    expect(cleanPrivateView(good, 1)).toEqual(good);
    // una vista vecchia arrivata in ritardo non sostituisce la nuova
    const old: PrivateSeatView = { ...good, n: good.n - 1, money: 1 };
    (phone as unknown as { receive(m: NetMessage, f: string): void }).receive({ t: 'private', view: old }, 'schermo');
    expect(phone.priv).toEqual(good);
  });

  it('con privateExtras = false non parte nessuna vista privata', () => {
    const t = table(2);
    t.host.privateExtras = false;
    t.sent.length = 0;
    t.host.act(chooseBotAction(t.host.state!, t.ctx));
    t.net.flush();
    expect(t.sent.some((x) => x.msg.t === 'state')).toBe(true);
    expect(t.sent.some((x) => x.msg.t === 'private' || (x.msg.t === 'state' && x.msg.priv))).toBe(false);
    expect(t.host.refreshPrivate()).toBe(0);
  });

  it('refreshPrivate manda la vista aggiornata solo al posto chiesto', () => {
    const t = table(3);
    t.sent.length = 0;
    t.host.privateExtras = (_s, seat) => (seat === 2 ? { advice: { k: 'why.bankrupt' } } : {});
    expect(t.host.refreshPrivate(2)).toBe(1);
    t.net.flush();
    expect(t.sent.map((x) => [x.to, x.msg.t])).toEqual([['tel-2', 'private']]);
    expect(t.phones.get(2)!.priv!.advice).toEqual({ k: 'why.bankrupt' });
    expect(t.phones.get(1)!.priv!.advice).toBeNull();
  });
});
