// Paesaggi sonori e musica per mappa: solo dati e calcoli puri (nessuna Web Audio qui, niente
// Three.js). Tutto è sintetizzato al momento da audio.ts e ambient.ts: nessun file audio.
//
// Chiavi audio: lago, montagna, isola (le tre mappe illustrate) e venezia, metropoli, riviera,
// borgo, natale (per le mappe future: Codex le collega ai tabelloni). Un id sconosciuto usa "base".
//
// Ciclo 2 (C14): ogni suono delle tre città appartiene a un piano (fondo, attività, primo piano)
// che audioMix.ts regola con vento, pioggia, ora del giorno e distanza della telecamera.
import type { AudioPlane } from '../contracts/cycle2';
import { sceneKeyFor, type Mood, type SceneKey } from './audioKeys';

// Chiavi, atmosfere e moodFor stanno in audioKeys.ts (leggero, nel pacchetto iniziale); questo file
// con i dati dei paesaggi si carica al primo tocco insieme ad ambient.ts e audioMix.ts.
export { BOARD_SCENES, MOODS, moodFor, SCENE_KEYS, sceneKeyFor, type Mood, type MoodInput, type SceneKey } from './audioKeys';


// Un suono che ritorna ogni tanto (remi, onde, campanelli…). Tutto sintetizzato:
//  noise: soffio filtrato (acqua, vento, folla, treno) con attacco e rilascio;
//  chirp: nota breve che scivola (uccelli, gabbiani);
//  bell: rintocco con armonica (campane, campanelli);
//  pluck: nota pizzicata (mercato, corde).
export interface AmbientLayer {
  id: string;
  kind: 'noise' | 'chirp' | 'bell' | 'pluck';
  // ogni quanti secondi, tra un minimo e un massimo (scelto a caso a ogni ripetizione)
  every: [number, number];
  // frequenze in Hz (filtro per "noise", note per gli altri), una scelta a caso
  freqs: number[];
  // durata in secondi e volume relativo (0-1)
  dur: number;
  vol: number;
  // per "noise": attacco in secondi (onde e treni salgono piano); per "chirp": arrivo della scivolata
  attack?: number;
  slide?: number;
  // quante volte si ripete di fila (passi, colpi di remo, campanelli)
  repeat?: number;
  gap?: number;
  // posizione stereo fissa o casuale entro ±pan
  pan?: number;
  // piano del mix (C14); senza piano il suono va nell'attività
  plane?: AudioPlane;
}

// Fondo continuo: rumore filtrato che respira lentamente.
export interface AmbientBed {
  // filtro passa-basso e passa-banda del rumore
  lowpass: number;
  vol: number;
  // respiro del volume: periodo in secondi e profondità (0-1)
  swell?: [number, number];
}

// Colore della musica dinamica su quella mappa.
export interface SceneMusic {
  // trasposizione in semitoni rispetto a Do
  transpose: number;
  bpm: number;
  // timbro dell'arpeggio
  wave: OscillatorType;
}

// Una sezione musicale di una mappa (4 battute): giro di accordi, schema arpeggio (8 ottavi) e melodia (16 quarti).
export interface MusicSection {
  id: string;
  chords: readonly (readonly [number, number, number])[];
  arp: readonly number[];
  melody: readonly number[];
}

export interface SceneScore {
  sections: readonly MusicSection[];
  // ordine di alternanza delle sezioni (indici in sections, almeno 3 sezioni diverse)
  order: readonly number[];
}

// Partiture originali distinte per Lago, Alpi (montagna), Venti (isola) e base (tutte con 3 sezioni alternate).
export const SCENE_SCORES: Record<'lago' | 'montagna' | 'isola' | 'base', SceneScore> = {
  // Lago dell'Imbarcadero: barcarola morbida e distesa (3 sezioni A-B-A-C)
  lago: {
    sections: [
      {
        id: 'approdo',
        chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
        arp: [0, 1, 2, 1, 0, 2, 1, -1],
        melody: [72, -1, 76, 74, 72, -1, 69, -1, 69, 72, 74, -1, 71, -1, 67, -1],
      },
      {
        id: 'pontile',
        chords: [[52, 55, 59], [53, 57, 60], [50, 53, 57], [55, 59, 62]],
        arp: [0, 2, 1, 2, -1, 1, 2, 0],
        melody: [76, 79, 76, -1, 77, -1, 74, 72, 74, -1, 72, 71, 74, -1, -1, -1],
      },
      {
        id: 'riflessi',
        chords: [[57, 60, 64], [52, 55, 59], [53, 57, 60], [60, 64, 67]],
        arp: [2, 1, 0, 1, 2, -1, 1, 0],
        melody: [81, -1, 79, 76, 79, -1, 76, -1, 77, 76, 74, 72, 72, -1, -1, -1],
      },
    ],
    order: [0, 1, 0, 2],
  },
  // Passo Alpino: respiro di montagna, quinte aperte e passi regolari (3 sezioni A-B-C-B)
  montagna: {
    sections: [
      {
        id: 'valle',
        chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
        arp: [0, 2, 0, 1, 2, 1, 0, -1],
        melody: [67, 72, 74, -1, 76, 74, 71, -1, 72, -1, 69, 72, 74, 72, 69, -1],
      },
      {
        id: 'cresta',
        chords: [[50, 53, 57], [55, 59, 62], [60, 64, 67], [57, 60, 64]],
        arp: [0, -1, 2, 1, 0, 2, -1, 1],
        melody: [74, 77, 76, 74, 79, -1, 76, 74, 76, -1, 72, 74, 76, -1, 72, -1],
      },
      {
        id: 'eco',
        chords: [[53, 57, 60], [60, 64, 67], [55, 59, 62], [60, 64, 67]],
        arp: [0, 1, 2, -1, 2, 1, 0, -1],
        melody: [77, -1, 76, 72, 79, -1, 76, -1, 74, 76, 79, 74, 72, -1, -1, -1],
      },
    ],
    order: [0, 1, 2, 1],
  },
  // Isola dei Venti: ritmo vivace e sincopato, aria di mare (3 sezioni A-B-A-C)
  isola: {
    sections: [
      {
        id: 'brezza',
        chords: [[60, 64, 67], [53, 57, 60], [50, 53, 57], [55, 59, 62]],
        arp: [0, 2, -1, 1, 2, 0, 1, 2],
        melody: [72, 76, -1, 79, 77, 74, -1, 72, 74, 77, -1, 76, 74, -1, 71, -1],
      },
      {
        id: 'vele',
        chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
        arp: [0, 1, 2, 0, -1, 2, 1, 2],
        melody: [76, -1, 81, 79, 77, 76, 74, -1, 79, 76, 72, 76, 74, -1, -1, -1],
      },
      {
        id: 'faro',
        chords: [[52, 55, 59], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
        arp: [2, 0, 1, 2, 0, -1, 2, 1],
        melody: [79, 76, 74, 76, 72, -1, 76, 79, 81, 79, 77, 76, 74, -1, 79, -1],
      },
    ],
    order: [0, 1, 0, 2],
  },
  // Base / altre mappe: progressione classica articolata in 3 sezioni
  base: {
    sections: [
      {
        id: 'tema',
        chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
        arp: [0, 2, 1, 2, 0, -1, 2, 1],
        melody: [76, -1, 74, 72, 69, -1, 72, -1, 72, -1, 71, 69, 67, -1, -1, -1],
      },
      {
        id: 'ponte',
        chords: [[52, 55, 59], [53, 57, 60], [50, 53, 57], [55, 59, 62]],
        arp: [0, 1, 2, 1, 0, 2, 1, -1],
        melody: [74, -1, 76, 79, 77, -1, 74, -1, 72, 74, 76, -1, 74, -1, -1, -1],
      },
      {
        id: 'ritorno',
        chords: [[53, 57, 60], [55, 59, 62], [57, 60, 64], [60, 64, 67]],
        arp: [0, 2, 1, -1, 0, 2, 1, 2],
        melody: [77, -1, 76, 74, 76, -1, 72, -1, 74, -1, 72, 71, 72, -1, -1, -1],
      },
    ],
    order: [0, 1, 0, 2],
  },
};

export function scoreFor(id: string | null | undefined): SceneScore {
  const key = sceneKeyFor(id);
  if (key === 'lago' || key === 'montagna' || key === 'isola') return SCENE_SCORES[key];
  return SCENE_SCORES.base;
}

export interface SceneConfig {
  key: SceneKey;
  bed: AmbientBed;
  layers: AmbientLayer[];
  music: SceneMusic;
}

export const SCENES: Record<SceneKey, SceneConfig> = {
  base: {
    key: 'base',
    bed: { lowpass: 500, vol: 0.05, swell: [14, 0.3] },
    layers: [{ id: 'uccellini', kind: 'chirp', every: [9, 18], freqs: [2400, 2800, 3100], dur: 0.12, vol: 0.05, slide: 1.3, repeat: 3, gap: 0.14, pan: 0.6 }],
    music: { transpose: 0, bpm: 92, wave: 'triangle' },
  },
  // lago dell'imbarcadero: sciacquio, remi, campana lontana del pontile
  lago: {
    key: 'lago',
    bed: { lowpass: 380, vol: 0.07, swell: [9, 0.45] },
    layers: [
      { id: 'vapore', kind: 'noise', every: [17, 20], freqs: [1150, 1360], dur: 0.21, vol: 0.045, attack: 0.025, repeat: 5, gap: 0.3, pan: -0.55, plane: 'attivita' },
      { id: 'fischio', kind: 'chirp', every: [40, 64], freqs: [698], dur: 0.63, vol: 0.024, attack: 0.1, slide: 1.07, pan: -0.45, plane: 'attivita' },
      // attività: gli approdi (remi e anatre)
      { id: 'remi', kind: 'noise', every: [7, 13], freqs: [700, 900], dur: 0.35, vol: 0.12, attack: 0.08, repeat: 3, gap: 1.1, pan: 0.5, plane: 'attivita' },
      { id: 'anatre', kind: 'chirp', every: [16, 30], freqs: [520, 610], dur: 0.16, vol: 0.06, slide: 0.8, repeat: 2, gap: 0.2, pan: 0.7, plane: 'attivita' },
      // primo piano: il mercato del pontile (bancarelle e campana)
      { id: 'mercato', kind: 'pluck', every: [11, 20], freqs: [392, 440, 523], dur: 0.25, vol: 0.035, repeat: 3, gap: 0.22, pan: -0.4, plane: 'primoPiano' },
      { id: 'campana-pontile', kind: 'bell', every: [35, 60], freqs: [523], dur: 2.2, vol: 0.05, pan: -0.6, plane: 'primoPiano' },
    ],
    music: { transpose: -2, bpm: 86, wave: 'sine' },
  },
  // passo alpino: vento in quota, campanacci, aquila
  montagna: {
    key: 'montagna',
    bed: { lowpass: 900, vol: 0.06, swell: [11, 0.6] },
    layers: [
      // fondo: la valle (campanacci, aquila, raffiche)
      { id: 'campanacci', kind: 'bell', every: [10, 20], freqs: [784, 698, 880], dur: 0.9, vol: 0.05, repeat: 2, gap: 0.45, pan: 0.8, plane: 'fondo' },
      { id: 'aquila', kind: 'chirp', every: [25, 45], freqs: [1800], dur: 0.6, vol: 0.04, slide: 0.6, pan: 0.5, plane: 'fondo' },
      { id: 'raffica', kind: 'noise', every: [15, 28], freqs: [1400], dur: 2.5, vol: 0.06, attack: 1.2, plane: 'fondo' },
      // attività: il trenino del passo che sale piano
      { id: 'treno', kind: 'noise', every: [30, 55], freqs: [260, 320], dur: 4.5, vol: 0.07, attack: 2, pan: 0.7, plane: 'attivita' },
      // primo piano: la stazione (segnale a due note)
      { id: 'stazione', kind: 'bell', every: [28, 48], freqs: [659, 523], dur: 0.7, vol: 0.04, repeat: 2, gap: 0.5, pan: -0.5, plane: 'primoPiano' },
    ],
    music: { transpose: 2, bpm: 88, wave: 'triangle' },
  },
  // isola dei venti: onde lunghe, gabbiani, sartie che sbattono
  isola: {
    key: 'isola',
    bed: { lowpass: 650, vol: 0.06, swell: [7, 0.7] },
    layers: [
      // fondo: le onde lunghe
      { id: 'onde', kind: 'noise', every: [6, 9], freqs: [500, 600], dur: 3.2, vol: 0.1, attack: 1.4, plane: 'fondo' },
      // attività: la darsena (gabbiani e scafi che battono sul molo)
      { id: 'gabbiani', kind: 'chirp', every: [12, 24], freqs: [1300, 1500], dur: 0.25, vol: 0.05, slide: 0.7, repeat: 3, gap: 0.3, pan: 0.8, plane: 'attivita' },
      { id: 'darsena', kind: 'noise', every: [10, 18], freqs: [300, 360], dur: 0.18, vol: 0.06, attack: 0.02, repeat: 2, gap: 0.6, pan: -0.6, plane: 'attivita' },
      // primo piano: le vele (sartie che sbattono)
      { id: 'sartie', kind: 'pluck', every: [14, 26], freqs: [196, 220], dur: 0.3, vol: 0.04, repeat: 2, gap: 0.25, pan: -0.5, plane: 'primoPiano' },
    ],
    music: { transpose: 5, bpm: 96, wave: 'triangle' },
  },
  // Venezia fantastica: remi nei canali, acqua sotto i ponti, campanile
  venezia: {
    key: 'venezia',
    bed: { lowpass: 420, vol: 0.07, swell: [8, 0.5] },
    layers: [
      { id: 'remi-canale', kind: 'noise', every: [6, 11], freqs: [650, 800], dur: 0.4, vol: 0.12, attack: 0.1, repeat: 2, gap: 1.4, pan: 0.6 },
      { id: 'campanile', kind: 'bell', every: [30, 50], freqs: [392, 440], dur: 3, vol: 0.06, repeat: 3, gap: 1.2, pan: -0.4 },
      { id: 'piccioni', kind: 'chirp', every: [18, 30], freqs: [420], dur: 0.2, vol: 0.04, slide: 0.85, repeat: 3, gap: 0.22, pan: 0.7 },
    ],
    music: { transpose: -3, bpm: 84, wave: 'sine' },
  },
  // Metropoli futuristica: treni sospesi, ronzio della città, segnali
  metropoli: {
    key: 'metropoli',
    bed: { lowpass: 300, vol: 0.08, swell: [20, 0.2] },
    layers: [
      { id: 'treno-sospeso', kind: 'noise', every: [14, 24], freqs: [1200, 1600], dur: 3.5, vol: 0.09, attack: 1.6, pan: 0.9 },
      { id: 'segnale', kind: 'pluck', every: [9, 16], freqs: [1046, 1318], dur: 0.15, vol: 0.04, repeat: 2, gap: 0.18, pan: -0.6 },
      { id: 'droni', kind: 'chirp', every: [20, 35], freqs: [3000], dur: 0.5, vol: 0.03, slide: 1.2, pan: 0.5 },
    ],
    music: { transpose: 1, bpm: 104, wave: 'square' },
  },
  // Riviera italiana: onde corte sulla spiaggia, gabbiani, chitarra lontana
  riviera: {
    key: 'riviera',
    bed: { lowpass: 700, vol: 0.06, swell: [5, 0.6] },
    layers: [
      { id: 'risacca', kind: 'noise', every: [4, 7], freqs: [800, 950], dur: 2.2, vol: 0.1, attack: 0.9 },
      { id: 'gabbiani', kind: 'chirp', every: [14, 26], freqs: [1400], dur: 0.22, vol: 0.05, slide: 0.7, repeat: 2, gap: 0.3, pan: 0.8 },
      { id: 'chitarra', kind: 'pluck', every: [20, 40], freqs: [330, 392, 440, 494], dur: 0.6, vol: 0.04, repeat: 4, gap: 0.3, pan: -0.5 },
    ],
    music: { transpose: 4, bpm: 100, wave: 'triangle' },
  },
  // Borgo medievale: mercato, fabbro, campane
  borgo: {
    key: 'borgo',
    bed: { lowpass: 550, vol: 0.06, swell: [12, 0.35] },
    layers: [
      { id: 'mercato', kind: 'noise', every: [8, 14], freqs: [1100, 1300], dur: 1.6, vol: 0.06, attack: 0.5, pan: 0.5 },
      { id: 'fabbro', kind: 'bell', every: [12, 22], freqs: [1568], dur: 0.25, vol: 0.05, repeat: 3, gap: 0.5, pan: -0.7 },
      { id: 'liuto', kind: 'pluck', every: [22, 40], freqs: [294, 330, 392], dur: 0.5, vol: 0.04, repeat: 3, gap: 0.28, pan: 0.6 },
    ],
    music: { transpose: -5, bpm: 90, wave: 'triangle' },
  },
  // Villaggio natalizio: campanelli della slitta, neve che scricchiola, carillon
  natale: {
    key: 'natale',
    bed: { lowpass: 260, vol: 0.05, swell: [16, 0.25] },
    layers: [
      { id: 'campanelli', kind: 'bell', every: [10, 18], freqs: [2093, 2349, 2637], dur: 0.35, vol: 0.05, repeat: 4, gap: 0.12, pan: 0.6 },
      { id: 'passi-neve', kind: 'noise', every: [12, 22], freqs: [2500], dur: 0.12, vol: 0.05, attack: 0.02, repeat: 4, gap: 0.42, pan: -0.5 },
      { id: 'carillon', kind: 'pluck', every: [26, 44], freqs: [1046, 1318, 1568, 1760], dur: 0.7, vol: 0.035, repeat: 4, gap: 0.35 },
    ],
    music: { transpose: 7, bpm: 88, wave: 'sine' },
  },
};

// Ambiente per un tabellone o una chiave audio; qualunque id sconosciuto usa "base".
export function sceneFor(id: string | null | undefined): SceneConfig {
  return SCENES[sceneKeyFor(id)];
}

// ---------- musica dinamica ----------

// Come cambia la musica in ogni momento della partita.
export interface MoodStyle {
  // moltiplica i battiti al minuto della mappa
  tempo: number;
  // volume relativo della musica
  vol: number;
  // accordi in minore (tensione)
  minor: boolean;
  // arpeggio su tutti gli ottavi
  busy: boolean;
  // ticchettio ritmico (asta)
  tick: boolean;
  // melodia sempre presente (vittoria)
  melody: boolean;
}

export const MOOD_STYLES: Record<Mood, MoodStyle> = {
  explore: { tempo: 1, vol: 1, minor: false, busy: false, tick: false, melody: false },
  project: { tempo: 1, vol: 1, minor: false, busy: true, tick: false, melody: true },
  auction: { tempo: 1.15, vol: 1.05, minor: false, busy: true, tick: true, melody: false },
  tension: { tempo: 1.05, vol: 0.95, minor: true, busy: false, tick: false, melody: false },
  victory: { tempo: 1.1, vol: 1.1, minor: false, busy: true, tick: false, melody: true },
};

// Secondi di dissolvenza tra un'atmosfera e l'altra.
export const MOOD_FADE = 1.2;

// ---------- posizione delle sorgenti ----------

// Posizione di una sorgente rispetto alla telecamera, in unità della scena: x a destra, z in
// avanti (davanti alla telecamera). Codex la ricava dalla vista 3D; qui niente Three.js.
export interface SpatialInput {
  x: number;
  z: number;
  // distanza oltre la quale il suono è al minimo (predefinita SPATIAL_FAR)
  far?: number;
}

export const SPATIAL_FAR = 30;
// volume minimo di un suono lontano (non sparisce mai del tutto)
export const SPATIAL_MIN_GAIN = 0.25;

// Posizione stereo (-1 sinistra, 1 destra) e volume (da SPATIAL_MIN_GAIN a 1).
export function spatialParams(p: SpatialInput | null | undefined): { pan: number; gain: number } {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return { pan: 0, gain: 1 };
  const dist = Math.hypot(p.x, p.z);
  const far = p.far && p.far > 0 ? p.far : SPATIAL_FAR;
  const pan = dist < 1e-6 ? 0 : Math.max(-1, Math.min(1, p.x / Math.max(dist, 4)));
  const gain = Math.max(SPATIAL_MIN_GAIN, 1 - (1 - SPATIAL_MIN_GAIN) * Math.min(1, dist / far));
  return { pan: Math.round(pan * 1000) / 1000, gain: Math.round(gain * 1000) / 1000 };
}

// Prossimo intervallo di un suono d'ambiente, dato un numero casuale tra 0 e 1.
export function nextInterval(layer: Pick<AmbientLayer, 'every'>, r: number): number {
  const [a, b] = layer.every;
  return a + (b - a) * Math.min(Math.max(r, 0), 1);
}
