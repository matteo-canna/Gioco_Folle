import type { Pose } from '../pieceStage';
import type { Body } from './body';
import type { Appearance } from '../../../engine';

// Tutto ciò che un personaggio può muovere in un istante. Le mani sono punti nello spazio del busto
// a riposo, i piedi punti sul pavimento: le braccia e le gambe si piegano di conseguenza.
export interface Frame {
  hips: number[]; turn: number[]; chest: number[]; head: number[];
  hands: number[][]; poles: number[][]; wrists: number[][];
  feet: number[][]; // x, y, z, inclinazione
  grip: number[]; // per ogni mano: 0 segue l'avambraccio, 1 tiene l'oggetto dritto come nella posa di scena
  face: number[]; // sorriso, bocca aperta, sopracciglia su, corruccio, palpebre, sguardo x, sguardo y, occhi che ridono
  prop: number[]; // rotazione dell'oggetto appeso al busto (volante, sacco)
}

export interface Gait {
  beat: number; stride: number; lift: number; bounce: number; sway: number; lean: number; crouch: number; width: number; swing: number;
}

export interface CastDef {
  tempo: number;
  gait: Gait;
  grip?: readonly [number, number]; // quanto ogni mano tiene dritto il proprio oggetto, di norma 0
  free: 0 | 1; // mano con cui saluta e batte il cinque
  mood?: { open?: number; joy?: number; frown?: number; smile?: number }; // espressione a riposo
  sculpt(look: Appearance, detail: number): Body;
  // Il gesto di mestiere, ogni tanto mentre aspetta (k va da 0 a 1 e torna a 0).
  habit(f: Frame, t: number, k: number): void;
  walk(f: Frame, phase: number): void;
  acts: Partial<Record<Pose, (f: Frame, t: number, power: number) => void>>;
}

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export function move(v: number[], to: readonly number[], k = 1) {
  for (let i = 0; i < to.length; i++) v[i] = lerp(v[i], to[i], k);
}
export function push(v: number[], by: readonly number[], k = 1) {
  for (let i = 0; i < by.length; i++) v[i] += by[i] * k;
}
