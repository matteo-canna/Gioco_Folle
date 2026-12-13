// Chiavi dei paesaggi sonori e atmosfere della musica: la parte leggera dell'audio, nel pacchetto
// iniziale. I dati dei paesaggi (audioScenes.ts), il lettore (ambient.ts) e il mix (audioMix.ts) si
// caricano al primo tocco.
//
// Chiavi audio: lago, montagna, isola (le tre mappe illustrate) e venezia, metropoli, riviera,
// borgo, natale (per mappe future). Un id sconosciuto usa "base".

export const SCENE_KEYS = ['base', 'lago', 'montagna', 'isola', 'venezia', 'metropoli', 'riviera', 'borgo', 'natale'] as const;
export type SceneKey = (typeof SCENE_KEYS)[number];

// Id dei tabelloni che hanno già un ambiente proprio (gli altri usano la propria chiave audio o "base").
export const BOARD_SCENES: Record<string, SceneKey> = {
  lago: 'lago',
  alpi: 'montagna',
  venti: 'isola',
  valle: 'montagna',
  isola: 'isola',
  citta: 'base',
};

// Chiave del paesaggio per un tabellone o una chiave audio; qualunque id sconosciuto usa "base".
export function sceneKeyFor(id: string | null | undefined): SceneKey {
  if (!id) return 'base';
  return (SCENE_KEYS as readonly string[]).includes(id) ? (id as SceneKey) : (BOARD_SCENES[id] ?? 'base');
}

// project (C15): un progetto cittadino si sta costruendo
export const MOODS = ['explore', 'project', 'auction', 'tension', 'victory'] as const;
export type Mood = (typeof MOODS)[number];


// Stato minimo della partita che serve per scegliere l'atmosfera (si può passare un GameState).
export interface MoodInput {
  phase: string;
  round?: number;
  rules?: { maxRounds?: number | null };
  players: { money: number; bankrupt: boolean }[];
}

// Atmosfera adatta allo stato: asta in corso, partita finita, tensione (qualcuno in debito o
// ultimi due giri di una partita a tempo) oppure esplorazione.
export function moodFor(state: MoodInput): Mood {
  if (state.phase === 'gameOver') return 'victory';
  if (state.phase === 'auction') return 'auction';
  const max = state.rules?.maxRounds;
  if (max && (state.round ?? 1) >= max - 1) return 'tension';
  if (state.players.some((p) => !p.bankrupt && p.money < 0)) return 'tension';
  return 'explore';
}

