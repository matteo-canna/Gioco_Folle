// Effetti e colonna sonora originali in Web Audio, nessun file audio. Il browser permette l'audio solo dopo un tocco dell'utente.
// In più: paesaggio sonoro per mappa (setScene), musica che cambia con la partita (setMood) e
// posizione stereo e distanza facoltative degli effetti (play con il secondo argomento).
// Senza Web Audio (o in un test) tutto diventa silenzioso e il gioco funziona lo stesso.
// Paesaggi (audioScenes.ts), lettore dei paesaggi (ambient.ts) e mix (audioMix.ts) si caricano al
// primo tocco (ready): prima di quel momento il browser non suonerebbe comunque nulla.
import type { AmbientPlayer } from './ambient';
import type { SceneConfig, SpatialInput } from './audioScenes';
import type { BurstGate, VoiceLimiter } from './audioMix';
import type { CueGate, CueRecipe } from './uiSounds';
import type { Beat, BeatWeight, UiCue } from '../contracts/cycle3';
import {lakePrefs} from './lakePrefs';
import { sceneKeyFor, type Mood } from './audioKeys';
import { DEFAULT_ENVIRONMENT, type AudioEnvironment, type MusicState } from '../contracts/cycle2';

interface AudioLib {
  scenes: typeof import('./audioScenes');
  ambient: typeof import('./ambient');
  mix: typeof import('./audioMix');
  ui: typeof import('./uiSounds');
}

type Sfx =
  | 'dice'
  | 'hop'
  | 'coin'
  | 'pay'
  | 'buy'
  | 'card'
  | 'jail'
  | 'gavel'
  | 'win'
  | 'error'
  | 'click'
  | 'event'
  | 'wheel'
  | 'share'
  | 'landmark'
  | 'goal'
  | 'bigRent'
  | 'groupComplete'
  | 'loan'
  | 'secretBid'
  | 'lastRound';

const PREF_SFX = 'sdrogopoli-effetti';
const PREF_MUSIC = 'sdrogopoli-musica';
const PREF_OWN = 'sdrogopoli-musica-mia';

// Volume del paesaggio sonoro rispetto alla musica (segue l'interruttore e il volume della musica).
export const AMBIENT_LEVEL = 0.9;

// Dipendenze sostituibili nei test: come creare il contesto audio e i numeri casuali dei suoni.
export interface AudioDeps {
  createContext?: () => AudioContext | null;
  random?: () => number;
}

function readPref(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

function writePref(key: string, on: boolean): void {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    /* ignora */
  }
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  // bus dell'atmosfera musicale attuale (uno nuovo a ogni cambio, il vecchio sfuma e si stacca)
  private moodBus: GainNode | null = null;
  private fadingBuses = new Set<GainNode>();
  private ambientGain: GainNode | null = null;
  private ambient: AmbientPlayer | null = null;
  // mappa scelta (id del tabellone o chiave audio) e il suo paesaggio, quando i dati sono arrivati
  private sceneId: string | null = null;
  private scene: SceneConfig | null = null;
  private mood: Mood = 'explore';
  // effetti con posizione: nodi da staccare a fine suono
  private spatialNodes = new Set<AudioNode>();
  private pausedByPage = false;
  private readonly random: () => number;
  private readonly createContext: () => AudioContext | null;
  private noise: AudioBuffer | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beat = 0;
  sfxOn = readPref(PREF_SFX, true);
  // il giocatore ascolta la sua musica da un'altra app: quella del gioco tace
  ownMusic = readPref(PREF_OWN, false);
  musicOn = !this.ownMusic && readPref(PREF_MUSIC, true);
  // volumi da 0 a 1 (impostazioni): 1 è il livello di sempre
  private sfxLevel = 1;
  private musicLevel = 1;
  // C14-C15: ambiente della scena, stato musicale in attesa del prossimo battere, voci e raffiche
  private env: AudioEnvironment = { ...DEFAULT_ENVIRONMENT };
  private music: MusicState = 'esplorazione';
  private pendingMood: Mood | null = null;
  private lib: AudioLib | null = null;
  private libLoad: Promise<void> | null = null;
  private voices: VoiceLimiter | null = null;
  private gate: BurstGate | null = null;
  private cueGate: CueGate | null = null;
  private pace: [number, boolean] = [1, false];

  constructor(deps: AudioDeps = {}) {
    this.random = deps.random ?? Math.random;
    this.createContext =
      deps.createContext ??
      (() => {
        if (typeof window === 'undefined') return null;
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        return Ctor ? new Ctor() : null;
      });
    this.applySession();
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    // gioco in secondo piano: si sospende tutto (niente suoni a vuoto né note accumulate);
    // tornando al gioco da un'altra app si riattiva
    const wake = () => {
      if (document.visibilityState === 'hidden') {
        this.pageHidden();
        return;
      }
      this.pageVisible();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', () => this.pageVisible());
    window.addEventListener('focus', () => this.pageVisible());
  }

  // iPhone (Safari 17 e successivi; altrove la proprietà non esiste e non succede nulla): con
  // "playback" i suoni del gioco si sentono anche con l'interruttore silenzioso, ma la musica delle
  // altre app si ferma; con "ambient" il gioco si mescola alla musica del giocatore.
  private applySession(): void {
    try {
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = this.ownMusic ? 'ambient' : 'playback';
    } catch {
      /* non supportato */
    }
  }

  // Pagina nascosta (altra scheda o app): sospende il contesto audio.
  pageHidden(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.pausedByPage = true;
    void this.ctx.suspend().catch(() => {});
  }

  // Pagina di nuovo visibile: riprende da dove era.
  pageVisible(): void {
    if (!this.ctx || this.ctx.state === 'running') return;
    this.pausedByPage = false;
    void this.ctx.resume().catch(() => {});
  }

  get suspendedInBackground(): boolean {
    return this.pausedByPage;
  }

  // Da chiamare dentro un gestore di clic: crea o riattiva il contesto audio.
  unlock(): void {
    if (!this.ctx) {
      let created: AudioContext | null = null;
      try {
        created = this.createContext();
      } catch {
        created = null;
      }
      if (!created) return;
      this.ctx = created;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6 * this.sfxLevel;
      this.master.connect(this.ctx.destination);
      // la musica ha un suo volume, separato da quello degli effetti
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume();
      this.musicGain.connect(this.ctx.destination);
      // il paesaggio sonoro segue la musica ma ha un suo nodo
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = this.ambientVolume();
      this.ambientGain.connect(this.ctx.destination);
      // mezzo secondo di rumore bianco per dadi e martelletto (due secondi: serve anche alle onde)
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = this.random() * 2 - 1;
    }
    void this.ready();
    // su iPhone il contesto può restare 'interrupted' dopo una chiamata o un'altra app
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    if (this.musicOn) {
      this.startMusic();
      this.startAmbient();
    }
  }

  // Lettore delle canzoni personali dell'app per Mac (localTrack.ts): i file stanno solo sul computer di chi gioca.
  // null = musica originale del gioco.
  private song: HTMLAudioElement | null = null;
  setSong(song: HTMLAudioElement | null): void {
    this.stopMusic();
    this.song = song;
    if (song && this.ctx) this.wireSong();
    if (this.musicOn) this.startMusic();
  }
  private wired = new WeakSet<HTMLAudioElement>();
  private wireSong(): void {
    if (!this.song || this.wired.has(this.song)) return;
    this.wired.add(this.song);
    // la musica del gioco è un sottofondo molto basso: una canzone vera a quel livello quasi non si sente
    const boost = this.ctx!.createGain();
    boost.gain.value = 4;
    boost.connect(this.musicGain!);
    this.ctx!.createMediaElementSource(this.song).connect(boost);
  }

  setSfx(on: boolean): void {
    this.sfxOn = on;
    writePref(PREF_SFX, on);
  }

  // Volumi da 0 a 100, applicati subito anche alla musica che sta suonando.
  setVolumes(sfx: number, music: number): void {
    this.sfxLevel = Math.min(Math.max(sfx, 0), 100) / 100;
    this.musicLevel = Math.min(Math.max(music, 0), 100) / 100;
    if (!this.ctx || !this.master || !this.musicGain) return;
    this.master.gain.setTargetAtTime(Math.max(0.6 * this.sfxLevel, 0.0001), this.ctx.currentTime, 0.05);
    if (this.musicPlaying) this.musicGain.gain.setTargetAtTime(this.musicVolume(), this.ctx.currentTime, 0.05);
    if (this.ambientGain) this.ambientGain.gain.setTargetAtTime(this.ambientVolume(), this.ctx.currentTime, 0.05);
  }

  private musicVolume(): number {
    return Math.max(0.6 * 0.18 * this.musicLevel, 0.0001);
  }

  private ambientVolume(): number {
    return Math.max(AMBIENT_LEVEL * this.musicLevel * (this.currentScene==='lago'?lakePrefs.ambient/100:1), 0.0001);
  }

  // "La mia musica" (Spotify o un'altra app): spegne la musica del gioco e non ferma l'altra.
  // Tornando a quella del gioco, la musica riparte.
  setOwnMusic(on: boolean): void {
    if (on) this.setMusic(false);
    this.ownMusic = on;
    writePref(PREF_OWN, on);
    this.applySession();
    if (!on) this.setMusic(true);
  }

  setMusic(on: boolean): void {
    // riaccendere la musica del gioco vuol dire non ascoltare più la propria
    if (on && this.ownMusic) {
      this.ownMusic = false;
      writePref(PREF_OWN, false);
      this.applySession();
    }
    this.musicOn = on;
    writePref(PREF_MUSIC, on);
    if (on) {
      this.startMusic();
      this.startAmbient();
    } else {
      this.stopMusic();
      this.stopAmbient();
    }
  }

  // ---------- paesaggio sonoro e atmosfera ----------

  // Paesaggio sonoro della mappa: id del tabellone o chiave audio (venezia, metropoli, riviera,
  // borgo, natale…). Un id sconosciuto usa il suono di base. Si può chiamare prima del primo tocco:
  // parte appena l'audio è sbloccato. Richiamarla con la stessa mappa non riavvia nulla.
  setScene(id: string | null | undefined): void {
    if (sceneKeyFor(id) === this.currentScene && (this.ambient?.running || !this.ctx)) return;
    this.sceneId = id ?? null;
    if(this.ctx && this.ambientGain)this.ambientGain.gain.setTargetAtTime(this.ambientVolume(),this.ctx.currentTime,.05);
    this.scene = this.lib ? this.lib.scenes.sceneFor(id) : null;
    this.stopAmbient();
    if (this.musicOn) this.startAmbient();
  }

  // Fine partita o ritorno al menu: spegne il paesaggio sonoro e torna all'esplorazione.
  // Gli effetti e la musica restano disponibili; nessun nodo resta attaccato.
  stopScene(): void {
    this.stopAmbient();
    this.sceneId = null;
    this.scene = this.lib ? this.lib.scenes.sceneFor(null) : null;
    this.pendingMood = null;
    this.music = 'esplorazione';
    this.setMood('explore');
  }

  // Atmosfera della musica (vedi moodFor in audioScenes.ts): passa all'altra con una dissolvenza.
  setMood(mood: Mood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!this.ctx || !this.musicGain || !this.musicTimer || !this.lib) return;
    const { MOOD_FADE, MOOD_STYLES } = this.lib.scenes;
    const now = this.ctx.currentTime;
    const old = this.moodBus;
    if (old) {
      old.gain.cancelScheduledValues(now);
      old.gain.setTargetAtTime(0.0001, now, MOOD_FADE / 3);
      this.fadingBuses.add(old);
      setTimeout(() => {
        try {
          old.disconnect();
        } catch {
          /* già staccato */
        }
        this.fadingBuses.delete(old);
      }, (MOOD_FADE + 2) * 1000);
    }
    this.moodBus = this.ctx.createGain();
    this.moodBus.gain.setValueAtTime(0.0001, now);
    this.moodBus.gain.setTargetAtTime(MOOD_STYLES[mood].vol, now, MOOD_FADE / 3);
    this.moodBus.connect(this.musicGain);
  }

  // Stato della musica (audioMix.musicStateFor): il cambio avviene all'inizio della prossima
  // battuta, mai a metà. Senza musica in corso vale subito.
  setMusicState(state: MusicState): void {
    this.music = state;
    // prima che il mix arrivi si ricorda soltanto lo stato: ready() lo applica
    if (!this.lib) return;
    const mood = this.lib.mix.MUSIC_MOOD[state];
    if (!this.musicTimer) {
      this.pendingMood = null;
      this.setMood(mood);
      return;
    }
    this.pendingMood = mood === this.mood ? null : mood;
  }

  get musicState(): MusicState {
    return this.music;
  }

  // Ambiente della scena (vento, pioggia, ora del giorno, telecamera): regola i tre piani del
  // paesaggio sonoro delle tre città. Si può chiamare spesso: valori uguali non cambiano nulla.
  setEnvironment(env: Partial<AudioEnvironment>): void {
    const next = { ...this.env, ...env };
    const same = (Object.keys(next) as (keyof AudioEnvironment)[]).every((k) => next[k] === this.env[k]);
    this.env = next;
    if (!same) this.applyMix();
  }

  get environment(): AudioEnvironment {
    return { ...this.env };
  }

  // Velocità di gioco (fattore di SPEEDS in prefs.ts) e replay: a velocità alte gli effetti uguali
  // ravvicinati si saltano (BurstGate).
  setPace(speedFactor: number, replay = false): void {
    this.pace = [speedFactor, replay];
    if (this.lib) {
      this.gate = this.lib.mix.BurstGate.forPace(speedFactor, replay);
      this.cueGate = this.lib.ui.CueGate.forPace(speedFactor, replay);
    }
  }

  get activeVoices(): number {
    return this.voices?.active ?? 0;
  }

  // Carica il mix (piani della città, limite di voci, raffiche). Lo fa già unlock(); le prove lo aspettano.
  // Carica paesaggi, lettore e mix (lo fa già unlock; le prove lo aspettano). Arrivati i dati,
  // se l'audio è sbloccato e la musica accesa partono musica e paesaggio.
  ready(): Promise<void> {
    this.libLoad ??= Promise.all([import('./audioScenes'), import('./ambient'), import('./audioMix'), import('./uiSounds')]).then(([scenes, ambient, mix, ui]) => {
      this.lib = { scenes, ambient, mix, ui };
      this.cueGate = ui.CueGate.forPace(...this.pace);
      this.scene = scenes.sceneFor(this.sceneId);
      this.voices = new mix.VoiceLimiter();
      this.gate = mix.BurstGate.forPace(...this.pace);
      this.setMood(mix.MUSIC_MOOD[this.music]);
      if (this.ctx && this.musicOn) {
        this.startMusic();
        this.startAmbient();
      }
    });
    return this.libLoad;
  }

  private applyMix(glide = 0.8): void {
    const city = this.lib?.mix.cityOfScene(this.currentScene);
    if (this.lib && city && this.ambient?.running) this.ambient.setMix(this.lib.mix.mixFor(city, this.env), glide);
  }

  get currentScene(): string {
    return sceneKeyFor(this.sceneId);
  }

  get currentMood(): Mood {
    return this.mood;
  }

  // Nodi audio ancora attaccati per paesaggio, atmosfere che sfumano ed effetti con posizione.
  get liveNodes(): number {
    return (this.ambient?.liveNodes ?? 0) + this.fadingBuses.size + this.spatialNodes.size;
  }

  private startAmbient(): void {
    if (!this.ctx || !this.ambientGain || !this.noise || this.ambient?.running || !this.lib || !this.scene) return;
    this.ambient = new this.lib.ambient.AmbientPlayer(this.ctx, this.ambientGain, this.noise, this.scene, this.random);
    this.ambient.start();
    this.applyMix(0.05);
  }

  private stopAmbient(): void {
    this.ambient?.stop();
    this.ambient = null;
  }

  // ---------- effetti ----------

  lakeFestival(){
    if(!this.ctx || !this.musicGain || !this.musicOn)return;
    const start=this.ctx.currentTime;
    [392,494,587,784,659,587,494,587,784].forEach((f,i)=>
      this.tone(f,start+i*.16,.28,'triangle',.11,undefined,this.musicGain!));
  }

  private tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, slideTo?: number, out?: AudioNode): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(out ?? this.master!);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private burst(start: number, dur: number, freq: number, vol = 0.25, out?: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(g).connect(out ?? this.master!);
    src.start(start);
    src.stop(start + dur);
  }

  // Uscita per un effetto con posizione: panoramica stereo e volume secondo la distanza.
  private spatialOut(where: SpatialInput | undefined): AudioNode | undefined {
    if (!where || !this.ctx || !this.lib) return undefined;
    const { pan, gain } = this.lib.scenes.spatialParams(where);
    if (pan === 0 && gain === 1) return undefined;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const nodes: AudioNode[] = [g];
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.master!);
      nodes.push(p);
    } else g.connect(this.master!);
    for (const n of nodes) this.spatialNodes.add(n);
    // gli effetti durano meno di 2 secondi: poi si staccano
    setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* già staccato */
        }
        this.spatialNodes.delete(n);
      }
    }, 2500);
    return g;
  }

  // Ciclo 3 (L5): suono dell'interfaccia o di una battuta, dalle ricette di uiSounds.ts, con
  // volume uniforme (cueScale), filtro contro le raffiche secondo velocità e replay (CueGate) e
  // limite di voci. Prima del primo tocco, con gli effetti spenti o senza mix caricato: silenzio.
  // Restituisce true se il suono è partito.
  cue(cue: UiCue, where?: SpatialInput, weight: BeatWeight = 'normal'): boolean {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running' || !this.lib) return false;
    const ui = this.lib.ui;
    const t = this.ctx.currentTime + 0.01;
    if (this.cueGate && !this.cueGate.allow(cue, weight, t)) return false;
    const recipe = ui.CUE_RECIPES[cue];
    if (this.voices && this.voices.admit(t, ui.cueDuration(cue), recipe.priority) === null) return false;
    const out = this.spatialOut(where);
    const k = ui.cueScale(cue);
    for (const l of recipe.layers) {
      if (l.kind === 'tone') this.tone(l.freq, t + l.at, l.dur, l.wave, Math.max(l.gain * k, 0.0002), l.to, out);
      else this.burst(t + l.at, l.dur, l.freq, Math.max(l.gain * k, 0.0002), out);
    }
    return true;
  }

  // Suona una ricetta sintetizzata arbitraria (usato anche da characterSounds.ts) rispettando
  // effetti spenti, volume master, limite di voci e posizione stereo.
  playRecipe(recipe: CueRecipe, scale: number, where?: SpatialInput): boolean {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime + 0.01;
    const dur = Math.max(...recipe.layers.map((l) => l.at + l.dur));
    if (this.voices && this.voices.admit(t, dur, recipe.priority) === null) return false;
    const out = this.spatialOut(where);
    for (const l of recipe.layers) {
      if (l.kind === 'tone') this.tone(l.freq, t + l.at, l.dur, l.wave, Math.max(l.gain * scale, 0.0002), l.to, out);
      else this.burst(t + l.at, l.dur, l.freq, Math.max(l.gain * scale, 0.0002), out);
    }
    return true;
  }

  // Suono di una battuta di describeStep (null = la battuta non ha suono o è stata filtrata).
  playBeat(beat: Beat, where?: SpatialInput): UiCue | null {
    if (!this.lib) return null;
    const cue = this.lib.ui.cueForBeat(beat);
    return cue && this.cue(cue, where, beat.weight) ? cue : null;
  }

  // "where" (facoltativo): posizione della sorgente rispetto alla telecamera, dalla vista 3D.
  play(sfx: Sfx, where?: SpatialInput): void {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.01;
    const steps=this.currentScene==='lago'?lakePrefs.characters/100:1;
    if(sfx==='hop'&&!steps)return;
    // raffiche (velocità alte, replay) e limite di voci: i suoni meno importanti cedono il posto
    if (this.gate && !this.gate.allow(sfx, t)) return;
    if (this.voices && this.lib && this.voices.admit(t, this.lib.mix.SFX_DURATION[sfx] ?? 0.5, this.lib.mix.SFX_PRIORITY[sfx] ?? 1) === null) return;
    this.duck(sfx, t);
    const out = this.spatialOut(where);
    const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, slideTo?: number) => this.tone(freq, start, dur, type, vol, slideTo, out);
    const burst = (start: number, dur: number, freq: number, vol = 0.25) => this.burst(start, dur, freq, vol, out);
    switch (sfx) {
      case 'dice':
        // dadi che rotolano: una serie di colpetti sempre più radi
        for (let i = 0, at = 0; i < 7; i++, at += 0.04 + i * 0.012) burst(t + at, 0.04, 2500 + this.random() * 1500, 0.35);
        break;
      case 'hop':
        tone(520, t, 0.08, 'triangle', 0.15*steps, 700);
        break;
      case 'coin':
        tone(988, t, 0.08, 'square', 0.12);
        tone(1319, t + 0.07, 0.25, 'square', 0.12);
        break;
      case 'pay':
        tone(440, t, 0.12, 'triangle', 0.2);
        tone(330, t + 0.1, 0.22, 'triangle', 0.2);
        break;
      case 'buy':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.25, 'triangle', 0.18));
        break;
      case 'card':
        tone(1568, t, 0.5, 'sine', 0.15);
        tone(2093, t + 0.06, 0.6, 'sine', 0.1);
        break;
      case 'jail':
        tone(196, t, 0.35, 'sawtooth', 0.12, 150);
        tone(185, t + 0.3, 0.45, 'sawtooth', 0.12, 120);
        break;
      case 'gavel':
        burst(t, 0.08, 900, 0.5);
        tone(180, t, 0.12, 'sine', 0.3, 90);
        break;
      case 'win':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.13, i === 5 ? 0.8 : 0.18, 'triangle', 0.22));
        break;
      case 'error':
        tone(160, t, 0.18, 'square', 0.1);
        break;
      case 'click':
        tone(880, t, 0.04, 'sine', 0.08);
        break;
      case 'event':
        // evento di quartiere: campanella squillante (< 1 s)
        tone(1319, t, 0.45, 'sine', 0.2);
        tone(2637, t, 0.3, 'sine', 0.08);
        tone(1568, t + 0.14, 0.5, 'sine', 0.18);
        break;
      case 'wheel':
        // Ruota del Mercato: giro con "tic" che rallentano (< 1 s)
        for (let i = 0, at = 0; i < 8; i++, at += 0.035 + i * 0.018) {
          tone(900 + (i % 2) * 180, t + at, 0.03, 'triangle', 0.16, 520);
        }
        break;
      case 'share':
        // quota comprata: moneta piccola e leggera (< 1 s)
        tone(1397, t, 0.07, 'sine', 0.14);
        tone(1760, t + 0.06, 0.18, 'triangle', 0.13);
        break;
      case 'landmark':
        // edificio speciale: accordo ascendente (< 1 s)
        [440, 554, 659, 880, 1109].forEach((f, i) => tone(f, t + i * 0.075, 0.34, 'triangle', 0.16));
        break;
      case 'goal':
        // traguardo sbloccato: fanfara corta (< 1 s)
        [587, 740, 880, 1175].forEach((f, i) => tone(f, t + i * 0.09, i === 3 ? 0.45 : 0.12, 'triangle', 0.2));
        break;
      case 'bigRent':
        // affitto elevato: colpo grave + discesa drammatica
        burst(t, 0.06, 700, 0.3);
        [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.07, 0.22, 'sawtooth', 0.13));
        break;
      case 'groupComplete':
        // quartiere completato: arpeggio brillante in maggiore
        [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * 0.065, i === 4 ? 0.45 : 0.14, 'triangle', 0.18));
        break;
      case 'loan':
        // prestito bancario: doppio rintocco metallico da cassaforte
        tone(740, t, 0.12, 'triangle', 0.16);
        tone(1109, t + 0.08, 0.22, 'sine', 0.16);
        tone(1480, t + 0.15, 0.28, 'sine', 0.12);
        break;
      case 'secretBid':
        // offerta in asta segreta: sigillo ovattato e discreto
        tone(330, t, 0.11, 'sine', 0.16, 440);
        tone(494, t + 0.09, 0.18, 'triangle', 0.12);
        break;
      case 'lastRound':
        // ultimo giro: doppio rintocco di campana solenne
        tone(880, t, 0.35, 'sine', 0.2);
        tone(1320, t, 0.25, 'sine', 0.08);
        tone(880, t + 0.26, 0.45, 'sine', 0.22);
        tone(1320, t + 0.26, 0.3, 'sine', 0.1);
        break;
    }
  }

  // Musica e ambiente si abbassano per un attimo sotto i suoni importanti.
  private duck(sfx: Sfx, t: number): void {
    const d = this.lib?.mix.duckFor(sfx);
    if (!d || !this.musicGain || !this.ambientGain) return;
    const music = this.musicPlaying ? this.musicVolume() : 0.0001;
    for (const [g, vol] of [[this.musicGain, music], [this.ambientGain, this.ambientVolume()]] as const) {
      if (vol <= 0.0001) continue;
      g.gain.setTargetAtTime(Math.max(vol * d.factor, 0.0001), t, 0.03);
      g.gain.setTargetAtTime(vol, t + d.seconds, 0.25);
    }
  }

  // ---------- musica ----------
  // Un piccolo brano originale: accordi morbidi e un arpeggio leggero, in loop.

  // giro di accordi (note MIDI): Do, La minore, Fa, Sol, Mi minore, Fa, Re minore, Sol
  private static readonly CHORDS = [
    [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62],
    [52, 55, 59], [53, 57, 60], [50, 53, 57], [55, 59, 62],
  ];
  // schema dell'arpeggio sugli 8 ottavi di ogni battuta (indice della nota dell'accordo, -1 = pausa)
  private static readonly ARP = [0, 2, 1, 2, 0, -1, 2, 1];
  // melodia: un ottavo ogni due, sopra l'accordo (gradi della scala di Do)
  private static readonly MELODY = [76, -1, 74, 72, 69, -1, 72, -1, 72, -1, 71, 69, 67, -1, -1, -1];

  private midi(n: number): number {
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  // accordi per la tensione (La minore, Fa, Re minore, Mi) e per la vittoria (Do, Fa, Sol, Do)
  private static readonly TENSION = [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]];
  private static readonly VICTORY = [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]];

  private startMusic(): void {
    if (!this.ctx || this.musicTimer) return;
    const song = this.song;
    if (song) {
      this.wireSong();
      this.musicGain!.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain!.gain.setTargetAtTime(this.musicVolume(), this.ctx.currentTime, 0.04);
      if (song.paused) void song.play().catch((e: Error) => {
        // file rovinato: si torna alla musica del gioco (un'interruzione o un blocco del browser no)
        if (e.name === 'NotSupportedError' && this.song === song) this.setSong(null);
      });
      return;
    }
    if(!this.lib)return;
    const { MOOD_STYLES } = this.lib.scenes;
    this.musicGain!.gain.cancelScheduledValues(this.ctx.currentTime);
    this.musicGain!.gain.setValueAtTime(this.musicVolume(), this.ctx.currentTime);
    // un solo bus attivo: niente tracce sovrapposte
    if (!this.moodBus) {
      this.moodBus = this.ctx.createGain();
      this.moodBus.gain.value = MOOD_STYLES[this.mood].vol;
      this.moodBus.connect(this.musicGain!);
    }
    this.nextBeat = this.ctx.currentTime + 0.1;
    // pianifica le note con un piccolo anticipo, come un sequencer
    this.musicTimer = setInterval(() => this.schedule(), 100);
  }

  private stopMusic(): void {
    this.song?.pause();
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    }
  }

  get musicPlaying(): boolean {
    return this.musicTimer !== null || this.song?.paused === false;
  }

  private schedule(): void {
    const ctx = this.ctx!;
    if (!this.lib || !this.scene) return;
    const bus = this.moodBus ?? this.musicGain!;
    const style = this.lib.scenes.MOOD_STYLES[this.mood];
    const { transpose, bpm, wave } = this.scene.music;
    const score = this.lib.scenes.scoreFor(this.currentScene);
    const eighth = 60 / (bpm * style.tempo) / 2;
    while (this.nextBeat < ctx.currentTime + 0.3) {
      const totalBars = Math.floor(this.beat / 8);
      const step = this.beat % 8;
      // cambio di stato musicale in attesa: parte sul primo ottavo della battuta
      if (step === 0 && this.pendingMood) {
        const m = this.pendingMood;
        this.pendingMood = null;
        this.setMood(m);
      }
      const sectionIdx = score.order[Math.floor(totalBars / 4) % score.order.length];
      const section = score.sections[sectionIdx];
      const chords = style.minor ? AudioEngine.TENSION : this.mood === 'victory' ? AudioEngine.VICTORY : section.chords;
      const bar = totalBars % chords.length;
      const chord = chords[bar].map((n) => n + transpose);
      const t = this.nextBeat;
      if (step === 0) {
        // accordo tenuto per tutta la battuta
        for (const n of chord) this.tone(this.midi(n - 12), t, eighth * 8, 'sine', 0.12, undefined, bus);
        this.tone(this.midi(chord[0] - 24), t, eighth * 4, 'triangle', 0.18, undefined, bus);
      }
      const a = style.busy ? step % 3 : section.arp[step];
      if (a >= 0) this.tone(this.midi(chord[a] + 12), t, eighth * 0.9, wave, 0.07, undefined, bus);
      // asta: ticchettio leggero a ogni ottavo, più forte sul battere
      if (style.tick && this.noise) this.tickAt(t, step % 2 === 0 ? 0.05 : 0.025, bus);
      const melIndex = (bar * 4 + Math.floor(step / 2)) % section.melody.length;
      const mel = section.melody[melIndex];
      if (step % 2 === 0 && mel > 0 && (style.melody || Math.floor(totalBars / 4) % 2 === 0 || sectionIdx > 0)) {
        this.tone(this.midi(mel + transpose), t, eighth * 1.8, 'sine', 0.1, undefined, bus);
      }
      this.nextBeat += eighth;
      this.beat++;
    }
  }

  private tickAt(t: number, vol: number, out: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + 0.04);
  }
}

export const audio = new AudioEngine();
export type { Sfx };
export type { Mood, SpatialInput } from './audioScenes';
