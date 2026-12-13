// Ciclo 3 (L8): ripresa sicura. La partita interrotta (pagina ricaricata, app chiusa, telefono
// bloccato) riparte dal punto esatto in ogni fase, per ogni tipo di partita; al massimo una
// scrittura ogni 500 ms; una scrittura rotta o senza spazio non fa perdere la copia buona.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { actingPlayer, applyAction, chooseBotAction, createGame, openRound, type Action, type GameContext, type GameRules, type GameState, type PlayerSetup } from '../src/engine';
import { attachLifecycle, consistent, localRecord, readResume, RESUME_KEY, resumePoint, ResumeWriter, tableRecord, tableSnapshot, type ResumeKind } from '../src/progression/resume';
import { backupKey, type StorageLike } from '../src/progression/safeStore';
import type { ResumePoint } from '../src/contracts/cycle3';
import { HostRoom } from '../src/net/host';
import { GuestRoom } from '../src/net/guest';
import { FakeNetwork } from '../src/net/transport';

class MemStore implements StorageLike {
  map = new Map<string, string>();
  quota = Infinity;
  // la prossima scrittura della chiave principale lascia testo troncato
  breakNext = false;
  sets = 0;
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (v.length > this.quota) throw Object.assign(new Error('pieno'), { name: 'QuotaExceededError' });
    this.sets++;
    if (this.breakNext && k === RESUME_KEY) {
      this.breakNext = false;
      this.map.set(k, v.slice(0, v.length >> 1));
      return;
    }
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

// Orologio e timer finti.
function clock() {
  let t = 1_000_000;
  const timers: { at: number; fn: () => void; id: number }[] = [];
  let ids = 0;
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => {
      const id = ++ids;
      timers.push({ at: t + ms, fn, id });
      return id;
    },
    clearTimer: (id: unknown) => {
      const i = timers.findIndex((x) => x.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    advance(ms: number) {
      t += ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > t) break;
        timers.shift();
        next.fn();
      }
    },
  };
}

const RULES: Partial<GameRules> = { projects: true, chains: true, mortgageChoice: true, secretAuctions: false, loans: true, maxRounds: 30 };

function setup(seed: number, rules: Partial<GameRules> = RULES) {
  const ctx: GameContext = { board: boardChoice(['lago', 'alpi', 'venti'][seed % 3]).data, cards };
  const players: PlayerSetup[] = Array.from({ length: 4 }, (_, i) => ({ name: `G${i}`, isBot: true, bot: { level: (['facile', 'normale', 'difficile'] as const)[(i + seed) % 3], style: 'equilibrato' as const } }));
  return { ctx, initial: createGame(players, ctx, rules, 4100 + seed) };
}

function playAll(initial: GameState, ctx: GameContext, from: { state: GameState; actions: Action[] } = { state: initial, actions: [] }) {
  const states = [from.state];
  const actions = [...from.actions];
  let s = from.state;
  for (let n = 0; s.phase !== 'gameOver' && n < 5000; n++) {
    const a = chooseBotAction(s, ctx);
    s = applyAction(s, a, ctx);
    actions.push(a);
    states.push(s);
  }
  return { states, actions, final: s };
}

const KINDS: Exclude<ResumeKind, 'online' | 'phones'>[] = ['local', 'campaign', 'training'];
const POINTS: ResumePoint[] = ['roll', 'buy', 'auction', 'trade', 'chain', 'debt', 'endTurn', 'mortgageChoice'];

describe('ripresa dal punto esatto', () => {
  it('in ogni fase della mossa e per ogni tipo di partita, con e senza scrittura alla chiusura', () => {
    const seen = new Map<ResumePoint, number>();
    for (let g = 0; g < 6; g++) {
      const { ctx, initial } = setup(g);
      const ref = playAll(initial, ctx);
      // un'interruzione per ogni tipo di punto (la prima volta che compare in questa partita)
      const cuts = new Map<ResumePoint, number>();
      ref.states.forEach((s, i) => {
        const p = resumePoint(s, ctx);
        if (!cuts.has(p) && i > 0 && p !== 'gameOver') cuts.set(p, i);
      });
      for (const [point, cut] of cuts) {
        seen.set(point, (seen.get(point) ?? 0) + 1);
        const kind = KINDS[(g + cut) % KINDS.length];
        for (const closing of [true, false]) {
          const store = new MemStore();
          const c = clock();
          const w = new ResumeWriter(store, { now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer });
          const extra = kind === 'campaign' ? { stageId: 'tappa-2' } : kind === 'training' ? { exerciseId: 'aste-1' } : {};
          for (let i = 1; i <= cut; i++) {
            // mosse dei computer ogni 120 ms
            c.advance(120);
            w.push(localRecord(kind, 'lago', initial, ref.actions.slice(0, i), ref.states[i], c.now(), extra));
          }
          expect(w.writes).toBeLessThanOrEqual(Math.ceil((cut * 120) / 500) + 1);
          if (closing) w.flush(); // pagehide: si scrive subito
          // la pagina muore qui: si rilegge da capo
          const read = readResume(store, ctx);
          expect(read.code).toBe('ok');
          const rec = read.data!;
          expect(rec.kind).toBe(kind);
          if (kind === 'campaign') expect(rec.stageId).toBe('tappa-2');
          if (kind === 'training') expect(rec.exerciseId).toBe('aste-1');
          const at = rec.actions.length;
          if (closing) {
            expect(at).toBe(cut);
            expect(resumePoint(rec.state, ctx)).toBe(point);
          } else {
            // senza chiusura pulita si perdono al massimo le mosse degli ultimi 500 ms
            expect(cut - at).toBeLessThanOrEqual(Math.ceil(500 / 120));
          }
          expect(JSON.stringify(rec.state)).toBe(JSON.stringify(ref.states[at]));
          // si riprende e si arriva alla stessa fine
          const rest = playAll(rec.initial, ctx, { state: rec.state, actions: rec.actions });
          expect(JSON.stringify(rest.final)).toBe(JSON.stringify(ref.final));
          expect(rest.actions).toEqual(ref.actions);
        }
      }
    }
    for (const p of POINTS) expect(seen.get(p) ?? 0, `punto ${p}`).toBeGreaterThan(0);
  }, 120_000);

  it('al massimo una scrittura ogni 500 ms, e l\'ultima mossa arriva sempre', () => {
    const { ctx, initial } = setup(1);
    const ref = playAll(initial, ctx);
    const store = new MemStore();
    const c = clock();
    const w = new ResumeWriter(store, { now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer });
    const times: number[] = [];
    const orig = store.setItem.bind(store);
    store.setItem = (k, v) => {
      if (k === RESUME_KEY) times.push(c.now());
      orig(k, v);
    };
    for (let i = 1; i < 200; i++) {
      c.advance(30);
      w.push(localRecord('local', 'lago', initial, ref.actions.slice(0, i), ref.states[i], c.now()));
    }
    expect(w.pending).toBe(true);
    c.advance(600);
    expect(w.pending).toBe(false);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(500);
    expect(times.length).toBeLessThanOrEqual(Math.ceil((199 * 30) / 500) + 2);
    expect(readResume(store, ctx).data!.actions.length).toBe(199);
  });

  it('scrittura rotta, dati che non tornano o spazio finito: resta la copia buona', () => {
    const { ctx, initial } = setup(2);
    const ref = playAll(initial, ctx);
    const store = new MemStore();
    const w = new ResumeWriter(store, { minGapMs: 0 });
    w.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 10), ref.states[10], 1));
    w.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 11), ref.states[11], 2));
    // testo troncato: safeWrite lo nota rileggendo e rimette quello di prima
    store.breakNext = true;
    expect(w.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 12), ref.states[12], 3)) === undefined).toBe(true);
    expect(w.last!.code).toBe('invalid');
    expect(readResume(store, ctx).data!.actions.length).toBe(11);
    // copia principale rovinata a mano: si legge la precedente
    store.map.set(RESUME_KEY, '{"rotto":');
    const r = readResume(store, ctx);
    expect(r.code).toBe('recovered');
    // la copia precedente è l'ultima buona (11 mosse: la scrittura rotta non l'ha toccata)
    expect(r.data!.actions.length).toBe(11);
    // stato che non torna con il registro: non si riprende quello, si va alla copia precedente
    const bad = JSON.parse(store.map.get(backupKey(RESUME_KEY))!);
    bad.state.players[0].money += 1;
    expect(consistent(bad, ctx)).toBe(false);
    store.map.set(RESUME_KEY, JSON.stringify(bad));
    expect(readResume(store, ctx).code).toBe('recovered');
    expect(readResume(store).code).toBe('ok');
    // spazio finito: la copia di prima resta intatta
    const full = new MemStore();
    const w2 = new ResumeWriter(full, { minGapMs: 0 });
    w2.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 5), ref.states[5], 1));
    full.quota = 10;
    w2.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 6), ref.states[6], 2));
    expect(w2.last!.code).toBe('quota');
    expect(readResume(full, ctx).data!.actions.length).toBe(5);
    // senza archivio non si rompe niente
    expect(new ResumeWriter(null, { minGapMs: 0 }).flush()).toBeNull();
    expect(readResume(null).code).toBe('unavailable');
  });

  it('chiusura della pagina e schermo spento scrivono subito', () => {
    const { ctx, initial } = setup(3);
    const ref = playAll(initial, ctx);
    const store = new MemStore();
    const c = clock();
    const w = new ResumeWriter(store, { now: c.now, setTimer: c.setTimer, clearTimer: c.clearTimer });
    const listeners = new Map<string, () => void>();
    const target = { addEventListener: (t: string, f: () => void) => void listeners.set(t, f), removeEventListener: (t: string) => void listeners.delete(t) };
    const doc = { ...target, visibilityState: 'visible' };
    const off = attachLifecycle(w, target, doc);
    w.push(localRecord('local', 'lago', initial, [], initial, 0));
    w.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 3), ref.states[3], 1));
    expect(w.pending).toBe(true);
    doc.visibilityState = 'hidden';
    listeners.get('visibilitychange')!();
    expect(w.pending).toBe(false);
    expect(readResume(store, ctx).data!.actions.length).toBe(3);
    w.push(localRecord('local', 'lago', initial, ref.actions.slice(0, 4), ref.states[4], 2));
    listeners.get('pagehide')!();
    expect(readResume(store, ctx).data!.actions.length).toBe(4);
    off();
    expect(listeners.size).toBe(0);
    w.clear();
    expect(readResume(store, ctx).data).toBeNull();
  });
});

// Tavolo con i telefoni e tavolo online: l'oste ricarica la pagina a metà asta o scambio, il tavolo
// riparte dal record salvato, i telefoni ritrovano il loro posto con la stessa chiave.
describe('ripresa del tavolo (telefoni e online)', () => {
  for (const kind of ['phones', 'online'] as const) {
    it(`${kind}: l'oste ricarica a metà asta e a metà scambio`, () => {
      const ctx: GameContext = { board: boardChoice('alpi').data, cards };
      const hits = new Set<string>();
      for (let g = 0; g < 8 && hits.size < 2; g++) {
        let net = new FakeNetwork();
        let host = new HostRoom(net.join('oste'), ctx, 'Oste', null, () => 0, 'alpi');
        const guest = new GuestRoom(net.join('tel'), 'Bea', null, 'chiave-bea', () => 0);
        net.flush();
        const players: PlayerSetup[] = [{ name: 'Ada' }, { name: 'Bea' }, { name: 'C', isBot: true, bot: { level: 'normale', style: 'equilibrato' } }, { name: 'D', isBot: true, bot: { level: 'difficile', style: 'equilibrato' } }];
        const state = openRound(createGame(players, ctx, { maxRounds: 25 }, 600 + g), ctx);
        if (kind === 'phones') host.startLocal(state, new Map([['tel', 1]]));
        else {
          host.startWith(state, new Map([['tel', 1]]));
        }
        net.flush();
        const store = new MemStore();
        const w = new ResumeWriter(store, { minGapMs: 0 });
        const save = () => w.push(tableRecord(kind, 'ABCD', JSON.parse(JSON.stringify(host.snapshot())), 0));
        save();
        const move = () => {
          const s = host.state!;
          const who = actingPlayer(s);
          if (host.isComputerSeat(who)) host.stepComputer();
          else if (who === 1) guest.send(chooseBotAction(guest.state!, ctx));
          else host.act(chooseBotAction(s, ctx));
          net.flush();
          save();
        };
        for (let n = 0; host.state!.phase !== 'gameOver' && n < 6000; n++) {
          const point = resumePoint(host.state!, ctx);
          if ((point === 'auction' || point === 'trade') && !hits.has(point)) {
            hits.add(point);
            const before = JSON.stringify(host.state);
            const moves = host.moves;
            // l'oste ricarica: nuova pagina, nuovo collegamento, record letto dall'archivio
            net.leave('oste');
            net.flush();
            expect(guest.connected).toBe(false);
            const rec = readResume(store, ctx).data!;
            expect(rec.kind).toBe(kind);
            expect(rec.table!.code).toBe('ABCD');
            const snap = tableSnapshot(rec)!;
            const old = net;
            net = old; // stessa rete: il telefono resta collegato e aspetta l'oste
            host = new HostRoom(net.join('oste'), ctx, 'Oste', null, () => 0, 'alpi');
            host.restore(snap as never);
            net.flush();
            expect(JSON.stringify(host.state)).toBe(before);
            expect(host.moves).toBe(moves);
            expect(resumePoint(host.state!, ctx)).toBe(point);
            // il telefono ha ripreso il suo posto con la stessa chiave
            expect(guest.seat).toBe(1);
            expect(guest.connected).toBe(true);
            expect(host.offlineSeats()).toEqual([]);
            expect(host.snapshot()!.phoneSeats).toEqual(kind === 'phones' ? [1] : undefined);
          }
          move();
        }
        expect(host.state!.phase).toBe('gameOver');
      }
      expect([...hits].sort()).toEqual(['auction', 'trade']);
    }, 60_000);
  }
});
