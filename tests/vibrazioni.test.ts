// Ciclo 3 (L6): vibrazioni del telefono con un finto navigator. Eventi giusti per chi tiene il
// telefono, una vibrazione ogni 300 ms al massimo, spente sui computer, preferenza ricordata.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, type GameContext } from '../src/engine';
import { describeStep } from '../src/engine/beats';
import type { Beat, BeatType } from '../src/contracts/cycle3';
import { HAPTIC_GAP_MS, HAPTIC_PATTERNS, Haptics, hapticDefault, hapticForBeat, isPhoneDevice, PREF_HAPTICS } from '../src/ui/haptics';

function fake() {
  const calls: (number | number[])[] = [];
  let t = 0;
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const nav = { vibrate: (p: number | number[]) => (calls.push(p), true) };
  return { calls, store, storage, nav, now: () => t, tick: (ms: number) => (t += ms) };
}

const beat = (type: BeatType, extra: Partial<Beat> = {}): Beat => ({ id: 'x', type, weight: 'normal', players: [1], spaces: [], ms: 0, ...extra }) as Beat;

describe('vibrazioni', () => {
  it('accese di serie sui telefoni, spente sui computer', () => {
    expect(hapticDefault(true)).toBe(true);
    expect(hapticDefault(false)).toBe(false);
    const mm = (coarse: boolean, small: boolean) => ({ matchMedia: (q: string) => ({ matches: q.includes('coarse') ? coarse : small }) }) as unknown as Window;
    expect(isPhoneDevice(mm(true, true))).toBe(true);
    expect(isPhoneDevice(mm(false, true))).toBe(false);
    expect(isPhoneDevice(mm(true, false))).toBe(false);
    expect(isPhoneDevice(null)).toBe(false);
    // in jsdom/node nessun telefono: spente
    const f = fake();
    expect(new Haptics({ navigator: f.nav, storage: f.storage }).enabled).toBe(false);
  });

  it('la scelta si ricorda e spegnere ferma la vibrazione', () => {
    const f = fake();
    const h = new Haptics({ navigator: f.nav, storage: f.storage, now: f.now });
    h.setEnabled(true);
    expect(f.store.get(PREF_HAPTICS)).toBe('1');
    expect(new Haptics({ navigator: f.nav, storage: f.storage }).enabled).toBe(true);
    h.setEnabled(false);
    expect(f.store.get(PREF_HAPTICS)).toBe('0');
    expect(f.calls.at(-1)).toBe(0);
    expect(h.fire('buy')).toBe(false);
  });

  it('al massimo una vibrazione ogni 300 ms', () => {
    const f = fake();
    const h = new Haptics({ navigator: f.nav, storage: f.storage, now: f.now, enabled: true });
    expect(h.fire('yourTurn')).toBe(true);
    f.tick(HAPTIC_GAP_MS - 1);
    expect(h.fire('buy')).toBe(false);
    f.tick(1);
    expect(h.fire('buy')).toBe(true);
    expect(f.calls).toEqual([HAPTIC_PATTERNS.yourTurn, HAPTIC_PATTERNS.buy]);
    for (const p of Object.values(HAPTIC_PATTERNS)) expect(p.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(500);
  });

  it('senza navigator.vibrate (iPhone, computer) non succede nulla e non si rompe niente', () => {
    const h = new Haptics({ navigator: {}, enabled: true, storage: null });
    expect(h.supported).toBe(false);
    expect(h.fire('gameOver')).toBe(false);
    const broken = new Haptics({ navigator: { vibrate: () => { throw new Error('no'); } }, enabled: true, storage: null, now: () => 0 });
    expect(broken.fire('buy')).toBe(false);
  });

  it('battute: solo quelle di chi tiene il telefono', () => {
    expect(hapticForBeat(beat('turn'), 1)).toBe('yourTurn');
    expect(hapticForBeat(beat('turn'), 2)).toBeNull();
    expect(hapticForBeat(beat('dice'), 1)).toBe('diceStop');
    expect(hapticForBeat(beat('buy'), 1)).toBe('buy');
    expect(hapticForBeat(beat('auctionEnd'), 1)).toBe('auctionWon');
    expect(hapticForBeat(beat('payment', { reason: 'rent', amount: 250, from: 1, to: 0 }), 1)).toBe('bigRent');
    expect(hapticForBeat(beat('payment', { reason: 'rent', amount: 250, from: 2, to: 1 }), 1)).toBe('bigRent');
    expect(hapticForBeat(beat('payment', { reason: 'rent', amount: 120, from: 1, to: 0 }), 1)).toBeNull();
    expect(hapticForBeat(beat('payment', { reason: 'rent', amount: 400, from: 2, to: 0 }), 1)).toBeNull();
    expect(hapticForBeat(beat('payment', { reason: 'tax', amount: 400, from: 1, to: 'bank' }), 1)).toBeNull();
    expect(hapticForBeat(beat('gameOver'), null)).toBe('gameOver');
    expect(hapticForBeat(beat('buy'), null)).toBeNull();
  });

  it('una partita vera: ogni vibrazione riguarda il posto del telefono e rispetta la distanza', () => {
    const ctx: GameContext = { board: boardChoice('lago').data, cards };
    let s = createGame(
      Array.from({ length: 3 }, (_, i) => ({ name: `C${i}`, isBot: true, bot: { level: 'normale' as const, style: 'equilibrato' as const } })),
      ctx,
      { maxRounds: 15 },
      77,
    );
    const f = fake();
    const h = new Haptics({ navigator: f.nav, storage: null, now: f.now, enabled: true });
    const times: number[] = [];
    let events = 0;
    for (let i = 0; i < 2000 && s.phase !== 'gameOver'; i++) {
      const a = chooseBotAction(s, ctx);
      const next = applyAction(s, a, ctx);
      for (const b of describeStep(s, next, a, ctx, { step: i + 1 })) {
        f.tick(b.ms.normal || 50);
        const e = hapticForBeat(b, 1);
        if (e && e !== 'gameOver') expect(b.players[0] === 1 || b.from === 1 || b.to === 1).toBe(true);
        if (e) events++;
        if (h.forBeat(b, 1)) times.push(f.now());
      }
      s = next;
    }
    expect(events).toBeGreaterThan(10);
    expect(times.length).toBeGreaterThan(5);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(HAPTIC_GAP_MS);
  });
});
