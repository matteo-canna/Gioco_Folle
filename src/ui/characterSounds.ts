// Firme sonore delle 20 pedine illustrate (C3): caricato su richiesta con import().
// Ogni pedina ha una ricetta sintetizzata originale sotto 0,6 secondi e normalizzata entro
// TARGET_PEAK (uiSounds.ts). La fanno partire `three/board3d.ts` (esultanza e costruzione) e `three/preview.ts` (scelta).
import { audio, type AudioEngine, type SpatialInput } from './audio';
import { cuePeak, TARGET_PEAK, type CueLayer, type CueRecipe } from './uiSounds';

export const CHARACTER_SOUND_IDS = [
  'banchiere',
  'poliziotto',
  'ladro',
  'muratore',
  'signora',
  'detective',
  'sindaco',
  'pilota',
  'chef',
  'dottoressa',
  'affarista',
  'postino',
  'giornalista',
  'aviatore',
  'pompiere',
  'atleta',
  'capitano',
  'mago',
  'pasticcera',
  'giardiniere',
] as const;

export type CharacterSoundId = (typeof CHARACTER_SOUND_IDS)[number];

const tone = (freq: number, at: number, dur: number, wave: OscillatorType, gain: number, to?: number): CueLayer => ({
  kind: 'tone',
  freq,
  at,
  dur,
  wave,
  gain,
  ...(to ? { to } : {}),
});
const noise = (freq: number, at: number, dur: number, gain: number): CueLayer => ({ kind: 'noise', freq, at, dur, gain });

// Picco massimo per le firme delle pedine (discreto, mai sopra TARGET_PEAK di uiSounds.ts).
export const CHARACTER_PEAK_LIMIT = TARGET_PEAK * 0.85;
export const MAX_CHARACTER_SOUND_DUR = 0.6;

export const CHARACTER_RECIPES: Record<CharacterSoundId, CueRecipe> = {
  // doppio tintinnio di monete
  banchiere: { priority: 2, layers: [tone(1568, 0, 0.1, 'sine', 0.28), tone(2093, 0.08, 0.22, 'triangle', 0.26)] },
  // fischietto corto a due altezze
  poliziotto: { priority: 2, layers: [tone(2200, 0, 0.12, 'sine', 0.24, 2450), tone(2450, 0.14, 0.16, 'sine', 0.22, 2100)] },
  // passi furtivi discendenti in pizzicato
  ladro: { priority: 2, layers: [tone(494, 0, 0.07, 'triangle', 0.24), tone(415, 0.09, 0.07, 'triangle', 0.22), tone(330, 0.18, 0.12, 'triangle', 0.2)] },
  // doppio colpo di martello sul legno
  muratore: { priority: 2, layers: [noise(1500, 0, 0.045, 0.45), tone(240, 0, 0.08, 'triangle', 0.26, 170), noise(1700, 0.14, 0.045, 0.4), tone(260, 0.14, 0.09, 'triangle', 0.24, 180)] },
  // arpeggio d'arpa acuto e leggero
  signora: { priority: 2, layers: [tone(880, 0, 0.14, 'sine', 0.2), tone(1109, 0.06, 0.16, 'sine', 0.2), tone(1319, 0.12, 0.22, 'sine', 0.2)] },
  // intervallo misterioso di terza minore
  detective: { priority: 2, layers: [tone(392, 0, 0.15, 'triangle', 0.26, 370), tone(466, 0.16, 0.24, 'sine', 0.24, 440)] },
  // mini fanfara civica
  sindaco: { priority: 2, layers: [tone(523, 0, 0.1, 'triangle', 0.25), tone(659, 0.1, 0.1, 'triangle', 0.25), tone(784, 0.2, 0.22, 'triangle', 0.26)] },
  // sgasata rapida ascendente
  pilota: { priority: 2, layers: [tone(180, 0, 0.26, 'sawtooth', 0.16, 560), noise(1200, 0.04, 0.22, 0.22)] },
  // tintinnio di pentola + sfrigolio breve
  chef: { priority: 2, layers: [tone(1760, 0, 0.18, 'sine', 0.22), tone(2637, 0.02, 0.14, 'sine', 0.12), noise(4200, 0.14, 0.14, 0.28)] },
  // doppio battito soffice da stetoscopio
  dottoressa: { priority: 2, layers: [tone(150, 0, 0.09, 'sine', 0.34, 110), tone(165, 0.15, 0.11, 'sine', 0.3, 115)] },
  // scatto di valigetta + nota brillante
  affarista: { priority: 2, layers: [noise(2800, 0, 0.035, 0.42), tone(740, 0.06, 0.11, 'square', 0.14), tone(1109, 0.15, 0.16, 'sine', 0.22)] },
  // corno postale a due note allegre
  postino: { priority: 2, layers: [tone(587, 0, 0.12, 'triangle', 0.26), tone(880, 0.13, 0.22, 'triangle', 0.26)] },
  // tasti macchina da scrivere + campanellino
  giornalista: { priority: 2, layers: [noise(3600, 0, 0.025, 0.38), noise(3400, 0.06, 0.025, 0.36), tone(2093, 0.14, 0.24, 'sine', 0.24)] },
  // fruscio d'elica che sale e scende
  aviatore: { priority: 2, layers: [noise(900, 0, 0.3, 0.3), tone(260, 0, 0.16, 'triangle', 0.22, 390), tone(390, 0.16, 0.18, 'triangle', 0.18, 290)] },
  // doppio rintocco acuto di campana
  pompiere: { priority: 2, layers: [tone(1397, 0, 0.14, 'triangle', 0.24), tone(1047, 0.13, 0.14, 'triangle', 0.24), tone(1397, 0.26, 0.18, 'triangle', 0.22)] },
  // trillo energico da fischietto sportivo
  atleta: { priority: 2, layers: [tone(1980, 0, 0.08, 'sine', 0.22, 2340), tone(2340, 0.09, 0.08, 'sine', 0.22, 1980), tone(2340, 0.18, 0.14, 'sine', 0.22)] },
  // quinta grave da sirena di porto
  capitano: { priority: 2, layers: [tone(196, 0, 0.34, 'triangle', 0.24, 188), tone(294, 0.04, 0.32, 'sine', 0.18, 286)] },
  // scintillio magico ascendente
  mago: { priority: 2, layers: [tone(1047, 0, 0.1, 'sine', 0.2), tone(1319, 0.06, 0.11, 'sine', 0.2), tone(1568, 0.12, 0.12, 'sine', 0.2), tone(2093, 0.18, 0.22, 'sine', 0.22)] },
  // triade dolce da carillon / glockenspiel
  pasticcera: { priority: 2, layers: [tone(1175, 0, 0.14, 'sine', 0.22), tone(1480, 0.08, 0.16, 'sine', 0.22), tone(1760, 0.16, 0.24, 'sine', 0.22)] },
  // fruscio di foglie e cinguettio breve
  giardiniere: { priority: 2, layers: [noise(3000, 0, 0.1, 0.24), tone(1650, 0.08, 0.09, 'sine', 0.22, 2250), tone(2100, 0.19, 0.11, 'sine', 0.2, 2550)] },
};

export function characterSoundDuration(id: CharacterSoundId): number {
  return Math.max(...CHARACTER_RECIPES[id].layers.map((l) => l.at + l.dur));
}

export function characterSoundScale(id: CharacterSoundId): number {
  return CHARACTER_PEAK_LIMIT / Math.max(cuePeak(CHARACTER_RECIPES[id]), 1e-6);
}

// Suona la firma sonora della pedina `id`. Restituisce false se l'id è sconosciuto o l'audio è spento.
export function playCharacterSound(id: string, where?: SpatialInput, target: AudioEngine = audio): boolean {
  if (!Object.hasOwn(CHARACTER_RECIPES, id)) return false;
  const key = id as CharacterSoundId;
  return target.playRecipe(CHARACTER_RECIPES[key], characterSoundScale(key), where);
}
