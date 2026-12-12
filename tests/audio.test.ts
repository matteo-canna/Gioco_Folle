// Audio: paesaggi sonori per mappa, atmosfere della musica, posizione delle sorgenti e ciclo di
// vita (sblocco, cambio mappa, silenzio, secondo piano) con un finto contesto Web Audio.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/ui/audio';
import { moodFor, nextInterval, sceneFor, spatialParams, SCENES, SPATIAL_MIN_GAIN } from '../src/ui/audioScenes';
import { moodForState, sceneKeyFor } from '../src/ui/sounds';
import { newGame } from './helpers';

// ---------- finto contesto audio ----------
class FakeParam {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number) {
    this.value = v;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  state: 'running' | 'suspended' = 'running';
  live = new Set<FakeNode>();
  created = 0;
  suspends = 0;
  resumes = 0;
  destination = new FakeNode(this, false);
  suspend() {
    this.suspends++;
    this.state = 'suspended';
    return Promise.resolve();
  }
  resume() {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
  createGain() {
    return Object.assign(new FakeNode(this), { gain: new FakeParam() });
  }
  createStereoPanner() {
    return Object.assign(new FakeNode(this), { pan: new FakeParam() });
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(this), { type: 'lowpass', frequency: new FakeParam(), Q: new FakeParam() });
  }
  createOscillator() {
    return Object.assign(new FakeSource(this), { type: 'sine', frequency: new FakeParam() });
  }
  createBufferSource() {
    return Object.assign(new FakeSource(this), { buffer: null as unknown, loop: false });
  }
  createBuffer(_c: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
}

class FakeNode {
  constructor(
    readonly ctx: FakeContext,
    count = true,
  ) {
    if (count) {
      ctx.created++;
      ctx.live.add(this);
    }
  }
  connect<T>(n: T): T {
    return n;
  }
  disconnect() {
    this.ctx.live.delete(this);
  }
}

class FakeSource extends FakeNode {
  onended: (() => void) | null = null;
  stopAt = Infinity;
  start() {}
  stop(at = 0) {
    this.stopAt = at;
  }
}

// fa finire i suoni il cui tempo è passato (come farebbe il browser)
function finishSounds(ctx: FakeContext) {
  for (const n of [...ctx.live]) if (n instanceof FakeSource && n.stopAt <= ctx.currentTime) n.onended?.();
}

function engine() {
  const ctx = new FakeContext();
  let r = 0;
  const e = new AudioEngine({ createContext: () => ctx as unknown as AudioContext, random: () => ((r = (r * 9301 + 49297) % 233280) / 233280) });
  return { e, ctx };
}

// ---------- dati ----------
describe('paesaggi sonori e musica', () => {
  it('un ambiente per ogni mappa e chiave, "base" per gli id sconosciuti', () => {
    for (const key of ['venezia', 'metropoli', 'riviera', 'borgo', 'natale', 'lago', 'montagna', 'isola']) {
      expect(sceneFor(key).key).toBe(key);
      expect(SCENES[key as keyof typeof SCENES].layers.length).toBeGreaterThanOrEqual(2);
    }
    expect(sceneFor('lago').key).toBe('lago');
    expect(sceneFor('alpi').key).toBe('montagna');
    expect(sceneFor('venti').key).toBe('isola');
    expect(sceneFor('tabellone-dell-editor').key).toBe('base');
    expect(sceneFor(undefined).key).toBe('base');
    expect(sceneKeyFor('alpi')).toBe('montagna');
    // i cinque paesaggi nuovi sono davvero diversi tra loro
    const fingerprints = ['venezia', 'metropoli', 'riviera', 'borgo', 'natale'].map((k) => sceneFor(k).layers.map((l) => l.id).join(','));
    expect(new Set(fingerprints).size).toBe(5);
    expect(nextInterval({ every: [4, 8] }, 0.5)).toBe(6);
  });

  it('atmosfera: esplorazione, asta, tensione, vittoria', () => {
    const s = newGame(['Anna', 'Bruno']);
    expect(moodForState(s)).toBe('explore');
    expect(moodFor({ ...s, phase: 'auction' })).toBe('auction');
    expect(moodFor({ ...s, phase: 'gameOver' })).toBe('victory');
    expect(moodFor({ ...s, players: [{ money: -20, bankrupt: false }, { money: 100, bankrupt: false }] })).toBe('tension');
    expect(moodFor({ ...s, round: 9, rules: { ...s.rules, maxRounds: 10 } })).toBe('tension');
    expect(moodFor({ ...s, round: 5, rules: { ...s.rules, maxRounds: 10 } })).toBe('explore');
  });

  it('posizione stereo e distanza dalla telecamera', () => {
    expect(spatialParams(null)).toEqual({ pan: 0, gain: 1 });
    expect(spatialParams({ x: 0, z: 0 })).toEqual({ pan: 0, gain: 1 });
    expect(spatialParams({ x: 10, z: 2 }).pan).toBeGreaterThan(0.5);
    expect(spatialParams({ x: -10, z: 2 }).pan).toBeLessThan(-0.5);
    expect(spatialParams({ x: 0, z: 100 }).gain).toBe(SPATIAL_MIN_GAIN);
    expect(spatialParams({ x: 0, z: 5 }).gain).toBeGreaterThan(spatialParams({ x: 0, z: 15 }).gain);
    expect(spatialParams({ x: NaN, z: 1 })).toEqual({ pan: 0, gain: 1 });
  });
});

// ---------- ciclo di vita ----------
describe('ciclo di vita dell\'audio', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('niente suoni prima del primo tocco; la mappa scelta prima parte allo sblocco', () => {
    const { e, ctx } = engine();
    e.setScene('venezia');
    e.play('coin');
    expect(ctx.created).toBe(0);
    e.unlock();
    expect(e.currentScene).toBe('venezia');
    expect(e.musicPlaying).toBe(true);
    expect(e.liveNodes).toBeGreaterThan(0);
  });

  it('senza Web Audio il gioco va avanti in silenzio', () => {
    const e = new AudioEngine({ createContext: () => null });
    expect(() => {
      e.unlock();
      e.setScene('natale');
      e.setMood('auction');
      e.play('dice', { x: 3, z: 4 });
      e.stopScene();
      e.pageHidden();
      e.pageVisible();
    }).not.toThrow();
    expect(e.liveNodes).toBe(0);
  });

  it('cambiando mappa o partita non restano suoni sovrapposti né nodi abbandonati', () => {
    const { e, ctx } = engine();
    e.unlock();
    e.setScene('riviera');
    for (let i = 0; i < 120; i++) {
      ctx.currentTime += 0.25;
      vi.advanceTimersByTime(250);
      finishSounds(ctx);
    }
    const busy = e.liveNodes;
    expect(busy).toBeGreaterThan(0);
    // i suoni finiti si staccano da soli: i nodi non crescono senza limite
    for (let i = 0; i < 400; i++) {
      ctx.currentTime += 0.25;
      vi.advanceTimersByTime(250);
      finishSounds(ctx);
    }
    expect(e.liveNodes).toBeLessThan(busy + 40);
    // stessa mappa: non riparte nulla
    const before = ctx.created;
    e.setScene('riviera');
    expect(ctx.created).toBe(before);
    // nuova mappa: il vecchio paesaggio si stacca tutto
    e.setScene('borgo');
    expect(e.currentScene).toBe('borgo');
    e.stopScene();
    vi.advanceTimersByTime(5000);
    expect(e.liveNodes).toBe(0);
    expect(e.currentScene).toBe('base');
  });

  it('atmosfere con dissolvenza: il bus vecchio si stacca dopo la sfumatura', () => {
    const { e } = engine();
    e.unlock();
    e.setMood('auction');
    e.setMood('tension');
    expect(e.currentMood).toBe('tension');
    expect(e.liveNodes).toBeGreaterThan(0);
    vi.advanceTimersByTime(5000);
    e.stopScene();
    vi.advanceTimersByTime(5000);
    expect(e.liveNodes).toBe(0);
    expect(e.currentMood).toBe('explore');
  });

  it('musica spenta: niente paesaggio; un solo sequencer anche sbloccando più volte', () => {
    const { e } = engine();
    e.unlock();
    e.unlock();
    e.unlock();
    const timers = vi.getTimerCount();
    e.unlock();
    expect(vi.getTimerCount()).toBe(timers);
    e.setMusic(false);
    expect(e.musicPlaying).toBe(false);
    expect(e.liveNodes).toBe(0);
    e.setScene('natale');
    expect(e.liveNodes).toBe(0);
    e.setMusic(true);
    expect(e.currentScene).toBe('natale');
    expect(e.liveNodes).toBeGreaterThan(0);
  });

  it('effetti spenti: nessun nodo; effetti con posizione si staccano dopo il suono', () => {
    const { e, ctx } = engine();
    e.unlock();
    e.setMusic(false);
    e.setSfx(false);
    const before = ctx.created;
    e.play('buy', { x: 8, z: 3 });
    expect(ctx.created).toBe(before);
    e.setSfx(true);
    e.play('buy', { x: 8, z: 3 });
    expect(e.liveNodes).toBe(2);
    vi.advanceTimersByTime(3000);
    expect(e.liveNodes).toBe(0);
  });

  it('secondo piano: sospende e riprende', () => {
    const { e, ctx } = engine();
    e.unlock();
    e.pageHidden();
    expect(ctx.suspends).toBe(1);
    expect(e.suspendedInBackground).toBe(true);
    e.play('coin');
    e.pageVisible();
    expect(ctx.resumes).toBeGreaterThanOrEqual(1);
    expect(e.suspendedInBackground).toBe(false);
  });
});
