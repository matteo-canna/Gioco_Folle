// Paesaggio sonoro di una mappa: un fondo continuo che respira e suoni che ritornano ogni tanto
// (remi, onde, campanelli…), tutto sintetizzato con la Web Audio API. Lo usa audio.ts.
// Ogni nodo creato viene ricordato e staccato in stop(): cambiando partita o mappa non restano
// suoni sovrapposti né nodi abbandonati.
import { nextInterval, type AmbientLayer, type SceneConfig } from './audioScenes';
import type { AudioPlane, PlaneMix } from '../contracts/cycle2';

type Source = AudioScheduledSourceNode;

export class AmbientPlayer {
  private nodes = new Set<AudioNode>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private due = new Map<string, number>();
  private out: GainNode;
  // un'uscita per piano (C14): volume, filtro e panoramica regolati da setMix
  private planes = new Map<AudioPlane, { gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode | null }>();
  private bedFilter: BiquadFilterNode | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    destination: AudioNode,
    private readonly noise: AudioBuffer,
    readonly scene: SceneConfig,
    private readonly random: () => number = Math.random,
  ) {
    this.out = this.track(ctx.createGain());
    this.out.gain.value = 1;
    this.out.connect(destination);
    for (const plane of ['fondo', 'attivita', 'primoPiano'] as AudioPlane[]) {
      const gain = this.track(ctx.createGain());
      gain.gain.value = 1;
      const filter = this.track(ctx.createBiquadFilter());
      filter.type = 'lowpass';
      filter.frequency.value = 12000;
      const pan = typeof ctx.createStereoPanner === 'function' ? this.track(ctx.createStereoPanner()) : null;
      gain.connect(filter);
      if (pan) filter.connect(pan).connect(this.out);
      else filter.connect(this.out);
      this.planes.set(plane, { gain, filter, pan });
    }
  }

  private planeOut(plane: AudioPlane | undefined): AudioNode {
    return this.planes.get(plane ?? 'attivita')?.gain ?? this.out;
  }

  // Applica il mix dei piani (audioMix.mixFor) con una transizione morbida.
  setMix(mix: PlaneMix[], glide = 0.8): void {
    const now = this.ctx.currentTime;
    for (const m of mix) {
      const p = this.planes.get(m.plane);
      if (!p) continue;
      p.gain.gain.setTargetAtTime(Math.max(m.gain, 0.0001), now, glide / 3);
      p.filter.frequency.setTargetAtTime(Math.max(m.lowpass, 60), now, glide / 3);
      p.pan?.pan.setTargetAtTime(m.pan, now, glide / 3);
      // il fondo continuo ha il suo filtro: il vento lo apre
      if (m.plane === 'fondo' && this.bedFilter) this.bedFilter.frequency.setTargetAtTime(Math.max(m.lowpass, 60), now, glide / 3);
    }
  }

  // Nodi ancora attaccati (serve ai test e per controllare che non ne restino).
  get liveNodes(): number {
    return this.nodes.size;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer) return;
    this.startBed();
    const now = this.ctx.currentTime;
    // il primo suono di ogni tipo arriva dopo un po', non tutti insieme
    for (const l of this.scene.layers) this.due.set(l.id, now + 1 + nextInterval(l, this.random()) / 2);
    this.timer = setInterval(() => this.tick(), 250);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.due.clear();
    for (const n of this.nodes) {
      try {
        if ('stop' in n && typeof (n as Source).stop === 'function') (n as Source).stop();
      } catch {
        /* già fermo */
      }
      try {
        n.disconnect();
      } catch {
        /* già staccato */
      }
    }
    this.nodes.clear();
    this.planes.clear();
    this.bedFilter = null;
  }

  private track<T extends AudioNode>(n: T, group?: AudioNode[]): T {
    this.nodes.add(n);
    group?.push(n);
    return n;
  }

  // Alla fine di un suono si staccano tutti i suoi nodi.
  private release(group: AudioNode[]): void {
    for (const n of group) {
      try {
        n.disconnect();
      } catch {
        /* già staccato */
      }
      this.nodes.delete(n);
    }
  }

  private startBed(): void {
    const { bed } = this.scene;
    const src = this.track(this.ctx.createBufferSource());
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.track(this.ctx.createBiquadFilter());
    filter.type = 'lowpass';
    filter.frequency.value = bed.lowpass;
    this.bedFilter = filter;
    const g = this.track(this.ctx.createGain());
    g.gain.value = bed.vol;
    src.connect(filter).connect(g).connect(this.planeOut('fondo'));
    if (bed.swell) {
      // respiro lento del fondo (onde, vento): un oscillatore lentissimo sul volume
      const lfo = this.track(this.ctx.createOscillator());
      lfo.frequency.value = 1 / bed.swell[0];
      const depth = this.track(this.ctx.createGain());
      depth.gain.value = bed.vol * bed.swell[1];
      lfo.connect(depth).connect(g.gain);
      lfo.start();
    }
    src.start();
  }

  private tick(): void {
    const now = this.ctx.currentTime;
    for (const l of this.scene.layers) {
      const at = this.due.get(l.id) ?? now;
      if (at > now + 0.3) continue;
      const repeat = l.repeat ?? 1;
      const freq = l.freqs[Math.floor(this.random() * l.freqs.length) % l.freqs.length];
      const pan = l.pan ? (this.random() * 2 - 1) * l.pan : 0;
      for (let i = 0; i < repeat; i++) this.voice(l, Math.max(at, now) + i * (l.gap ?? 0.2), freq, pan);
      this.due.set(l.id, Math.max(at, now) + nextInterval(l, this.random()));
    }
  }

  private voice(l: AmbientLayer, t: number, freq: number, pan: number): void {
    const ctx = this.ctx;
    const group: AudioNode[] = [];
    const g = this.track(ctx.createGain(), group);
    const panner = typeof ctx.createStereoPanner === 'function' ? this.track(ctx.createStereoPanner(), group) : null;
    const dest = this.planeOut(l.plane);
    if (panner) {
      panner.pan.value = pan;
      g.connect(panner).connect(dest);
    } else g.connect(dest);
    const attack = Math.max(0.005, l.attack ?? 0.01);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(l.vol, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(l.dur, attack + 0.02));
    let src: Source;
    if (l.kind === 'noise') {
      const b = this.track(ctx.createBufferSource(), group);
      b.buffer = this.noise;
      b.loop = true;
      const f = this.track(ctx.createBiquadFilter(), group);
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = 0.9;
      b.connect(f).connect(g);
      src = b;
    } else {
      const o = this.track(ctx.createOscillator(), group);
      o.type = l.kind === 'bell' ? 'sine' : l.kind === 'pluck' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (l.kind === 'chirp' && l.slide) o.frequency.exponentialRampToValueAtTime(freq * l.slide, t + l.dur);
      o.connect(g);
      src = o;
      if (l.kind === 'bell') {
        // armonica della campana
        const o2 = this.track(ctx.createOscillator(), group);
        const g2 = this.track(ctx.createGain(), group);
        o2.frequency.value = freq * 2.76;
        g2.gain.value = 0.3;
        o2.connect(g2).connect(g);
        o2.start(t);
        o2.stop(t + l.dur + 0.05);
      }
    }
    src.onended = () => this.release(group);
    src.start(t);
    src.stop(t + l.dur + 0.1);
  }
}
