// Mix dell'audio per città e musica a stati (C14-C15). Solo calcoli puri: niente Web Audio, niente
// Three.js, niente orologio (i tempi arrivano da fuori). audio.ts e ambient.ts applicano i numeri.
//
//  - tre piani per città: fondo, attività, primo piano, ognuno con le sue sorgenti tematiche;
//  - ambiente: vento, pioggia, ora del giorno, distanza e posizione della telecamera;
//  - stati della musica (esplorazione, progetto, asta, rischio, vittoria) che cambiano sul battere
//    della battuta, mai a metà;
//  - limite di voci contemporanee, abbassamento della musica sotto i suoni importanti e filtro dei
//    suoni a raffica (velocità alte e replay).
import type { AudioEnvironment, AudioPlane, CityId, MusicState, PlaneMix } from '../contracts/cycle2';
import { SCENES, spatialParams, type Mood, type MoodInput, type SceneKey } from './audioScenes';

export const AUDIO_PLANES: readonly AudioPlane[] = ['fondo', 'attivita', 'primoPiano'];

// Sorgenti tematiche di ogni piano (i nomi dei suoni in audioScenes.ts sono più dettagliati).
export const CITY_PLANES: Record<CityId, Record<AudioPlane, string[]>> = {
  lago: { fondo: ['acqua'], attivita: ['approdi'], primoPiano: ['mercato'] },
  alpi: { fondo: ['valle'], attivita: ['treno'], primoPiano: ['stazione'] },
  venti: { fondo: ['onde'], attivita: ['darsena'], primoPiano: ['vele'] },
};

// Paesaggio sonoro (audioScenes.ts) di ogni città.
export const CITY_SCENE: Record<CityId, SceneKey> = { lago: 'lago', alpi: 'montagna', venti: 'isola' };

export function cityOfScene(key: string): CityId | null {
  return (Object.keys(CITY_SCENE) as CityId[]).find((c) => CITY_SCENE[c] === key) ?? null;
}

// Suoni di audioScenes.ts per ogni piano della città (il fondo continuo è sempre nel piano "fondo").
export function cityPlanes(city: CityId): Record<AudioPlane, { sources: string[]; layers: string[] }> {
  const scene = SCENES[CITY_SCENE[city]];
  const out = {} as Record<AudioPlane, { sources: string[]; layers: string[] }>;
  for (const plane of AUDIO_PLANES) out[plane] = { sources: CITY_PLANES[city][plane], layers: scene.layers.filter((l) => (l.plane ?? 'attivita') === plane).map((l) => l.id) };
  return out;
}

export const DEFAULT_ENVIRONMENT: AudioEnvironment = { wind: 0.2, rain: 0, dayPhase: 0.5, distance: 18, x: 0, z: 10 };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
const round = (v: number) => Math.round(v * 1000) / 1000;

// Luce del giorno da 0 (notte) a 1 (mezzogiorno): dayPhase 0 e 1 sono mezzanotte, 0,5 mezzogiorno.
export function daylight(dayPhase: number): number {
  return round(Math.sin(Math.PI * clamp(dayPhase)));
}

// Distanze di riferimento della telecamera (unità della scena 3D).
export const NEAR = 8;
export const FAR = 40;

// Volume, panoramica e filtro di ogni piano per l'ambiente dato.
//  fondo: cresce con vento e pioggia, sempre presente (anche di notte), filtro più aperto col vento;
//  attività: segue il giorno (di notte un terzo) e cala un po' con la pioggia e da lontano;
//  primo piano: forte solo da vicino e di giorno, smorzato dalla pioggia, filtro che si chiude da
//  lontano (l'aria si mangia gli acuti), panoramica dalla posizione della telecamera.
export function mixFor(city: CityId, env: Partial<AudioEnvironment> = {}): PlaneMix[] {
  const e = { ...DEFAULT_ENVIRONMENT, ...env };
  const wind = clamp(e.wind);
  const rain = clamp(e.rain);
  const day = daylight(e.dayPhase);
  const near = 1 - clamp((e.distance - NEAR) / (FAR - NEAR));
  const { pan } = spatialParams({ x: e.x, z: e.z });
  const bed = SCENES[CITY_SCENE[city]].bed.lowpass;
  const planes = CITY_PLANES[city];
  return [
    { plane: 'fondo', sources: planes.fondo, gain: round(Math.min(1.6, 0.8 + wind * 0.5 + rain * 0.3)), pan: 0, lowpass: Math.round(bed * (1 + wind * 0.8)) },
    { plane: 'attivita', sources: planes.attivita, gain: round((0.33 + 0.67 * day) * (1 - rain * 0.45) * (0.6 + 0.4 * near)), pan: round(pan * 0.5), lowpass: Math.round(4000 + 6000 * near) },
    { plane: 'primoPiano', sources: planes.primoPiano, gain: round((0.2 + 0.8 * day) * (1 - rain * 0.7) * (0.12 + 0.88 * near)), pan, lowpass: Math.round(2500 + 9500 * near) },
  ];
}

// ---------- musica a stati ----------

export const MUSIC_STATES: readonly MusicState[] = ['esplorazione', 'progetto', 'asta', 'rischio', 'vittoria'];

// Stato musicale → atmosfera della musica di audio.ts.
export const MUSIC_MOOD: Record<MusicState, Mood> = { esplorazione: 'explore', progetto: 'project', asta: 'auction', rischio: 'tension', vittoria: 'victory' };

export interface MusicInput extends MoodInput {
  // progetti cittadini (C3): almeno uno con contributi e non ancora completato
  projects?: Record<string, { progress: number; completed: boolean }>;
  // giocatore che ascolta (per il rischio personale); senza, si guarda tutto il tavolo
  me?: number;
}

// Stato della musica: vittoria > asta > rischio (debiti, ultimi giri, poca cassa propria) >
// progetto in costruzione > esplorazione. Usa solo informazioni visibili a tutti.
export function musicStateFor(s: MusicInput): MusicState {
  if (s.phase === 'gameOver') return 'vittoria';
  if (s.phase === 'auction') return 'asta';
  const max = s.rules?.maxRounds;
  if (max && (s.round ?? 1) >= max - 1) return 'rischio';
  if (s.players.some((p) => !p.bankrupt && p.money < 0)) return 'rischio';
  if (s.me !== undefined && s.players[s.me] && !s.players[s.me].bankrupt && s.players[s.me].money < 100) return 'rischio';
  if (s.projects && Object.values(s.projects).some((p) => !p.completed && p.progress > 0)) return 'progetto';
  return 'esplorazione';
}

export const BEATS_PER_BAR = 4;

// Istante del prossimo inizio di battuta (in secondi del contesto audio) dopo `now`, per una musica
// partita a `start` con `bpm` battiti al minuto. Un cambio di stato aspetta sempre questo istante.
export function nextBarTime(now: number, start: number, bpm: number, beatsPerBar = BEATS_PER_BAR): number {
  const bar = (60 / Math.max(1, bpm)) * beatsPerBar;
  if (now <= start) return start;
  const n = Math.ceil((now - start) / bar - 1e-9);
  return round(start + n * bar);
}

// ---------- voci, abbassamento e raffiche ----------

export const MAX_VOICES = 12;

// Priorità degli effetti: quando le voci sono finite, uno nuovo entra solo togliendo il meno importante.
export const SFX_PRIORITY: Record<string, number> = {
  win: 9, lastRound: 8, groupComplete: 7, bigRent: 7, goal: 7, landmark: 6, gavel: 6, jail: 6, card: 5, event: 5, wheel: 5,
  buy: 4, loan: 4, share: 4, secretBid: 4, pay: 3, coin: 3, error: 3, dice: 2, hop: 1, click: 1,
};

// Durata indicativa degli effetti (secondi), per sapere quando una voce si libera.
export const SFX_DURATION: Record<string, number> = {
  win: 1.6, lastRound: 0.8, groupComplete: 0.8, bigRent: 0.5, goal: 0.8, landmark: 0.7, gavel: 0.15, jail: 0.8, card: 0.7, event: 0.7, wheel: 0.6,
  buy: 0.5, loan: 0.5, share: 0.3, secretBid: 0.3, pay: 0.35, coin: 0.35, error: 0.2, dice: 0.45, hop: 0.1, click: 0.05,
};

export class VoiceLimiter {
  private voices: { end: number; priority: number; id: number }[] = [];
  private next = 1;

  constructor(readonly max = MAX_VOICES) {}

  get active(): number {
    return this.voices.length;
  }

  // Può partire un suono? Se le voci sono finite toglie la meno importante (e la più vecchia) se
  // quella nuova conta di più; altrimenti la nuova non suona. Restituisce l'id della voce o null.
  admit(now: number, duration: number, priority: number): number | null {
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= this.max) {
      let weakest = 0;
      for (let i = 1; i < this.voices.length; i++) {
        const v = this.voices[i];
        const w = this.voices[weakest];
        if (v.priority < w.priority || (v.priority === w.priority && v.end < w.end)) weakest = i;
      }
      if (this.voices[weakest].priority >= priority) return null;
      this.voices.splice(weakest, 1);
    }
    const id = this.next++;
    this.voices.push({ end: now + Math.max(0.01, duration), priority, id });
    return id;
  }
}

// Di quanto si abbassano musica e ambiente sotto un effetto importante (moltiplicatore e durata).
export function duckFor(sfx: string): { factor: number; seconds: number } | null {
  const p = SFX_PRIORITY[sfx] ?? 0;
  if (p >= 8) return { factor: 0.35, seconds: SFX_DURATION[sfx] ?? 1 };
  if (p >= 6) return { factor: 0.6, seconds: SFX_DURATION[sfx] ?? 0.6 };
  return null;
}

// Suoni a raffica: a velocità alte e nel replay lo stesso effetto non si ripete prima di `gap`
// secondi e in ogni finestra di un secondo passano al massimo `perSecond` effetti. I suoni con
// priorità alta (vittoria, ultimo giro) passano sempre.
export class BurstGate {
  private last = new Map<string, number>();
  private window: number[] = [];

  constructor(
    public gap = 0,
    public perSecond = Infinity,
  ) {}

  // Regola il filtro per la velocità di gioco (fattore di speeds in prefs.ts) e per il replay.
  static forPace(speedFactor: number, replay = false): BurstGate {
    if (replay || !Number.isFinite(speedFactor)) return new BurstGate(0.5, 3);
    if (speedFactor >= 2) return new BurstGate(0.25, 5);
    return new BurstGate(0, Infinity);
  }

  allow(sfx: string, now: number): boolean {
    if ((SFX_PRIORITY[sfx] ?? 0) >= 8) return this.take(sfx, now);
    if (now - (this.last.get(sfx) ?? -Infinity) < this.gap) return false;
    this.window = this.window.filter((t) => now - t < 1);
    if (this.window.length >= this.perSecond) return false;
    return this.take(sfx, now);
  }

  private take(sfx: string, now: number): true {
    this.last.set(sfx, now);
    this.window.push(now);
    return true;
  }
}
