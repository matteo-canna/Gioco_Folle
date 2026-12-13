// Finto contesto Web Audio per i test dell'audio (nodi vivi, suoni che finiscono, sospensione).
import { AudioEngine } from '../src/ui/audio';

// ---------- finto contesto audio ----------
export class FakeParam {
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

export class FakeContext {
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

export class FakeNode {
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

export class FakeSource extends FakeNode {
  onended: (() => void) | null = null;
  stopAt = Infinity;
  start() {}
  stop(at = 0) {
    this.stopAt = at;
  }
}

// fa finire i suoni il cui tempo è passato (come farebbe il browser)
export function finishSounds(ctx: FakeContext) {
  for (const n of [...ctx.live]) if (n instanceof FakeSource && n.stopAt <= ctx.currentTime) n.onended?.();
}

export function engine() {
  const ctx = new FakeContext();
  let r = 0;
  const e = new AudioEngine({ createContext: () => ctx as unknown as AudioContext, random: () => ((r = (r * 9301 + 49297) % 233280) / 233280) });
  return { e, ctx };
}

