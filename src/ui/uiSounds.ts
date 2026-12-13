// Suoni dell'interfaccia (ciclo 3, L5): ricette di sintesi originali (nessun file audio), la mappa
// battuta della mossa → suono e un filtro contro le raffiche. Parte pura: nessun AudioContext qui,
// le ricette le suona audio.ts (audio.cue, audio.playBeat). Si carica al primo tocco con il resto
// dell'audio (audio.ready()), fuori dal pacchetto iniziale.
import type { Beat, BeatWeight, UiCue } from '../contracts/cycle3';
import { UI_CUES } from '../contracts/cycle3';

export { UI_CUES };
export type { UiCue };

// Uno strato del suono: un'oscillazione (tono) o un colpo di rumore filtrato.
export type CueLayer =
  | { kind: 'tone'; freq: number; to?: number; at: number; dur: number; wave: OscillatorType; gain: number }
  | { kind: 'noise'; freq: number; at: number; dur: number; gain: number };

export interface CueRecipe {
  layers: CueLayer[];
  // priorità per il limite di voci (come SFX_PRIORITY): più alta = non cede il posto
  priority: number;
}

const tone = (freq: number, at: number, dur: number, wave: OscillatorType, gain: number, to?: number): CueLayer => ({ kind: 'tone', freq, at, dur, wave, gain, ...(to ? { to } : {}) });
const noise = (freq: number, at: number, dur: number, gain: number): CueLayer => ({ kind: 'noise', freq, at, dur, gain });

// Le ricette. Tempi in secondi dall'inizio del suono, frequenze in Hz, guadagni prima della
// normalizzazione (vedi cueScale): contano solo le proporzioni tra gli strati.
export const CUE_RECIPES: Record<UiCue, CueRecipe> = {
  // tocco di un pulsante: clic di legno corto
  tap: { priority: 1, layers: [noise(3200, 0, 0.025, 0.5), tone(1180, 0, 0.05, 'sine', 0.35, 900)] },
  // pannello che si apre: fruscio di carta che sale
  panelOpen: { priority: 1, layers: [noise(2400, 0, 0.09, 0.3), tone(520, 0, 0.12, 'triangle', 0.3, 780)] },
  panelClose: { priority: 1, layers: [noise(1800, 0, 0.08, 0.3), tone(700, 0, 0.11, 'triangle', 0.3, 470)] },
  // dadi che rotolano sul feltro: colpetti sempre più radi
  diceRoll: { priority: 4, layers: [0, 0.05, 0.11, 0.18, 0.27, 0.38, 0.5].map((at, i) => noise(2600 + (i % 3) * 400, at, 0.035, 0.55 - i * 0.04)) },
  // dadi fermi: due tocchi sordi
  diceStop: { priority: 4, layers: [noise(900, 0, 0.05, 0.6), tone(170, 0, 0.09, 'sine', 0.5, 120), noise(1100, 0.07, 0.04, 0.4)] },
  // passo della pedina: tic leggero
  step: { priority: 0, layers: [tone(660, 0, 0.045, 'triangle', 0.4, 820), noise(4000, 0, 0.015, 0.15)] },
  // monete: una, poche, una cascata
  coinSmall: { priority: 2, layers: [tone(1568, 0, 0.09, 'square', 0.18), tone(2093, 0.05, 0.16, 'sine', 0.22)] },
  coinMedium: { priority: 3, layers: [tone(1319, 0, 0.08, 'square', 0.16), tone(1760, 0.06, 0.1, 'square', 0.14), tone(2349, 0.12, 0.22, 'sine', 0.2)] },
  coinLarge: { priority: 5, layers: [0, 0.05, 0.1, 0.16, 0.22, 0.3].map((at, i) => tone([1175, 1397, 1568, 1760, 2093, 2637][i], at, 0.14 + (i === 5 ? 0.2 : 0), i % 2 ? 'sine' : 'square', 0.15)) },
  // carta girata: fruscio e scatto
  cardFlip: { priority: 4, layers: [noise(5200, 0, 0.12, 0.35), noise(2200, 0.09, 0.05, 0.4), tone(880, 0.1, 0.08, 'triangle', 0.2, 1320)] },
  // timbro dell'acquisto: colpo pieno e piccolo rimbalzo
  stamp: { priority: 5, layers: [noise(700, 0, 0.07, 0.65), tone(140, 0, 0.16, 'sine', 0.55, 90), noise(1400, 0.1, 0.03, 0.25)] },
  // martelletto dell'asta: legno su legno
  gavel: { priority: 6, layers: [noise(900, 0, 0.06, 0.6), tone(220, 0, 0.1, 'sine', 0.45, 110), noise(1000, 0.16, 0.05, 0.45), tone(200, 0.16, 0.09, 'sine', 0.35, 100)] },
  // costruzione: martello e mattone appoggiato
  build: { priority: 5, layers: [noise(1600, 0, 0.05, 0.45), noise(1500, 0.12, 0.05, 0.4), tone(330, 0.22, 0.18, 'triangle', 0.3, 392), tone(494, 0.3, 0.2, 'sine', 0.22)] },
  // Caserma: sirena discreta, due note che scendono
  jailSiren: { priority: 7, layers: [tone(740, 0, 0.32, 'triangle', 0.28, 620), tone(620, 0.32, 0.36, 'triangle', 0.26, 520)] },
  // fallimento: discesa grave
  bankrupt: { priority: 8, layers: [noise(500, 0, 0.12, 0.35), ...[392, 330, 277, 196].map((f, i) => tone(f, i * 0.12, 0.26, 'sawtooth', 0.14))] },
  // vittoria: fanfara corta
  victory: { priority: 9, layers: [523, 659, 784, 1047, 1319].map((f, i) => tone(f, i * 0.11, i === 4 ? 0.7 : 0.18, 'triangle', 0.24)) },
};

// Quanto "pesa" ogni forma d'onda all'orecchio rispetto a un seno.
const WAVE_WEIGHT: Partial<Record<OscillatorType, number>> = { sine: 0.7, triangle: 0.8, square: 1.4, sawtooth: 1.3 };
const NOISE_WEIGHT = 0.9;

// Livello di picco stimato di una ricetta: il massimo, nel tempo, della somma degli strati che suonano.
export function cuePeak(r: CueRecipe): number {
  const times = r.layers.map((l) => l.at);
  let peak = 0;
  for (const t of times) {
    let sum = 0;
    for (const l of r.layers) if (l.at <= t && t < l.at + l.dur) sum += l.gain * (l.kind === 'noise' ? NOISE_WEIGHT : (WAVE_WEIGHT[l.wave] ?? 1));
    peak = Math.max(peak, sum);
  }
  return peak;
}

// Picco a cui si portano tutti i suoni: volume uniforme fra un clic e una fanfara.
export const TARGET_PEAK = 0.32;
// I suoni dell'interfaccia (tocco, pannelli) restano più discreti delle battute.
const QUIET: Partial<Record<UiCue, number>> = { tap: 0.55, panelOpen: 0.6, panelClose: 0.6, step: 0.5 };

// Fattore per cui moltiplicare i guadagni della ricetta.
export function cueScale(cue: UiCue): number {
  return (TARGET_PEAK * (QUIET[cue] ?? 1)) / Math.max(cuePeak(CUE_RECIPES[cue]), 1e-6);
}

// Durata di una ricetta in secondi (fine dell'ultimo strato).
export function cueDuration(cue: UiCue): number {
  return Math.max(...CUE_RECIPES[cue].layers.map((l) => l.at + l.dur));
}

// Suono di una battuta (null = nessun suono: la battuta si vede soltanto).
export function cueForBeat(b: Beat): UiCue | null {
  switch (b.type) {
    case 'dice':
      return 'diceRoll';
    case 'move':
      return b.jump ? null : 'step';
    case 'payment': {
      const a = b.amount ?? 0;
      return a >= 300 ? 'coinLarge' : a >= 100 ? 'coinMedium' : 'coinSmall';
    }
    case 'buy':
      return 'stamp';
    case 'auctionEnd':
      return b.players.length ? 'gavel' : null;
    case 'build':
    case 'hotel':
    case 'landmark':
      return 'build';
    case 'sell':
    case 'share':
      return 'coinSmall';
    case 'mortgage':
    case 'unmortgage':
    case 'loan':
      return 'coinMedium';
    case 'card':
      return 'cardFlip';
    case 'jail':
      return b.jail === 'in' ? 'jailSiren' : null;
    case 'trade':
      return b.trade === 'accepted' ? 'stamp' : b.trade === 'rejected' ? 'panelClose' : 'panelOpen';
    case 'project':
      return b.project?.kind === 'phase' ? 'build' : b.project?.kind === 'contribute' ? 'coinMedium' : null;
    case 'chain':
      return b.chain?.kind === 'offered' ? 'cardFlip' : b.chain?.kind === 'chosen' ? 'stamp' : null;
    case 'goal':
    case 'groupComplete':
      return 'coinLarge';
    case 'bankrupt':
      return 'bankrupt';
    case 'gameOver':
      return 'victory';
    default:
      // decline, auctionStart, bid, auctionPass, transfer, event, turn: solo immagine
      return null;
  }
}

// Filtro contro le raffiche: a velocità veloce e nei replay passano solo le battute che contano,
// mai due volte lo stesso suono troppo vicino, al massimo pochi suoni al secondo.
export class CueGate {
  private last = new Map<UiCue, number>();
  private window: number[] = [];

  constructor(
    // peso minimo che suona
    public minWeight: BeatWeight = 'small',
    // distanza minima fra due suoni uguali (s)
    public gap = 0.04,
    public perSecond = 14,
  ) {}

  // velocità: fattore di SPEEDS (Infinity = istantanea); replay: si rivede una partita
  static forPace(speedFactor: number, replay = false): CueGate {
    if (replay || !Number.isFinite(speedFactor)) return new CueGate('big', 0.4, 2);
    if (speedFactor >= 2) return new CueGate('normal', 0.18, 5);
    return new CueGate('small', 0.04, 14);
  }

  allow(cue: UiCue, weight: BeatWeight, now: number): boolean {
    const rank = { small: 0, normal: 1, big: 2 } as const;
    if (rank[weight] < rank[this.minWeight]) return false;
    // la vittoria e il fallimento suonano sempre
    const always = cue === 'victory' || cue === 'bankrupt';
    if (!always && now - (this.last.get(cue) ?? -Infinity) < this.gap) return false;
    this.window = this.window.filter((t) => now - t < 1);
    if (!always && this.window.length >= this.perSecond) return false;
    this.last.set(cue, now);
    this.window.push(now);
    return true;
  }
}
