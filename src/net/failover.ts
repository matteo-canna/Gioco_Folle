// Cambio d'oste sicuro (B1): se chi ha creato il tavolo non torna dopo un'attesa,
// uno degli ospiti rimasti prende la guida in modo deterministico (senza dividere la partita in due),
// oppure ciascuno può salvare la partita in locale e continuare contro i computer.
// Modulo puro: niente DOM, niente rete.
import { availableGoals, BOT_STYLES, SECRET_GOAL_IDS, seededRng, shuffle, type GameContext, type GameState, type SecretGoal, type SecretGoalId } from '../engine';
import { HIDDEN_GOAL } from './continuity';

// Attesa prima che gli ospiti avviino l'elezione automatica del nuovo oste.
export const HOST_TAKEOVER_MS = 20_000;
// Finestra per raccogliere le candidature simultanee prima di proclamare il nuovo oste.
export const CLAIM_WINDOW_MS = 2_000;

// Segreti appartenenti a un singolo posto: viaggiano solo dal dispositivo di quel posto verso il nuovo oste.
export interface SeatSecret {
  seat: number;
  secretGoal?: SecretGoal;
  sealedBid?: number;
}

export interface HostClaim {
  epoch: number;
  seat: number;
  moves: number;
  peerId: string;
}

export interface TakeoverPayload {
  epoch: number;
  state: GameState;
  moves: number;
  hostSeat: number;
  boardId: string;
  limitMs: number | null;
  peers: string[];
}

// Confronto deterministico tra due candidature: > 0 vince a, < 0 vince b, 0 uguali.
// 1) epoca più alta, 2) più mosse viste (stato più aggiornato), 3) posto più basso, 4) id dispositivo.
export function compareClaims(a: HostClaim, b: HostClaim): number {
  if (a.epoch !== b.epoch) return a.epoch - b.epoch;
  if (a.moves !== b.moves) return a.moves - b.moves;
  if (a.seat !== b.seat) return b.seat - a.seat;
  if (a.peerId === b.peerId) return 0;
  return a.peerId < b.peerId ? 1 : -1;
}

function isValidGoalId(id: unknown): id is SecretGoalId {
  return typeof id === 'string' && (SECRET_GOAL_IDS as readonly string[]).includes(id);
}

// Estrae dallo stato visibile solo i segreti del proprio posto (mai quelli degli altri).
export function extractOwnSecret(state: GameState | null, seat: number | null): SeatSecret | undefined {
  if (!state || seat === null || !state.players[seat]) return undefined;
  const out: SeatSecret = { seat };
  const goal = state.secretGoals?.[seat];
  if (goal && isValidGoalId(goal.id)) out.secretGoal = { ...goal };
  const bid = state.auction?.sealedBids?.[seat];
  if (typeof bid === 'number' && Number.isInteger(bid) && bid >= 0) out.sealedBid = bid;
  if (out.secretGoal === undefined && out.sealedBid === undefined) return undefined;
  return out;
}

// Ricostruisce uno stato giocabile per il nuovo oste partendo dall'ultimo snapshot pubblico:
// nuovo seme, mazzi rimescolati, segreti propri conservati e segnaposto validi per i posti ancora assenti.
export function rebuildHostState(
  snapshot: GameState,
  ctx: GameContext,
  mySeat: number | null,
  seed: number,
  knownSecrets?: Map<number, SeatSecret>,
): { state: GameState; placeholderGoals: Set<number> } {
  const s = structuredClone(snapshot);
  const cleanSeed = (seed >>> 0) || 1;
  s.seed = cleanSeed;
  s.rngState = cleanSeed;
  const rng = seededRng(cleanSeed);

  // I mazzi nello snapshot pubblico erano in ordine alfabetico: vanno rimescolati.
  for (const k of Object.keys(s.decks) as (keyof GameState['decks'])[]) {
    const deck = s.decks[k];
    if (Array.isArray(deck) && deck.length > 1) s.decks[k] = shuffle(deck, rng) as never;
  }

  // Applica eventuali segreti già noti (es. quello del nuovo oste o di ospiti già rientrati).
  if (knownSecrets) {
    for (const [seat, secret] of knownSecrets) applySeatSecret(s, seat, secret, null);
  }

  const placeholderGoals = new Set<number>();
  if (s.secretGoals) {
    const used = new Set<SecretGoalId>();
    for (const g of s.secretGoals) if (isValidGoalId(g.id)) used.add(g.id);
    const pool = shuffle(
      availableGoals(ctx).filter((id) => !used.has(id)),
      rng,
    );
    const fallbackPool = shuffle(availableGoals(ctx), rng);
    let idx = 0;
    let fbIdx = 0;
    s.secretGoals = s.secretGoals.map((g, i) => {
      if (i === mySeat || isValidGoalId(g.id)) return g;
      if ((g.id as string) === HIDDEN_GOAL || !isValidGoalId(g.id)) {
        placeholderGoals.add(i);
        const id = pool[idx++] ?? fallbackPool[fbIdx++ % fallbackPool.length] ?? 'group1';
        return { id };
      }
      return g;
    });
  }

  return { state: s, placeholderGoals };
}

// Ripristina i segreti di un singolo posto quando quel giocatore rientra dal nuovo oste.
// Non tocca mai altri posti e valida sempre i dati in ingresso.
export function applySeatSecret(
  state: GameState,
  seat: number,
  secret: SeatSecret | undefined,
  placeholderGoals: Set<number> | null,
): boolean {
  if (!secret || secret.seat !== seat || !state.players[seat]) return false;
  let changed = false;
  if (state.secretGoals && state.secretGoals[seat] && secret.secretGoal && isValidGoalId(secret.secretGoal.id)) {
    const cur = state.secretGoals[seat];
    const canReplace = cur.doneRound === undefined && (placeholderGoals === null || placeholderGoals.has(seat) || (cur.id as string) === HIDDEN_GOAL);
    if (canReplace) {
      state.secretGoals[seat] = { id: secret.secretGoal.id };
      placeholderGoals?.delete(seat);
      changed = true;
    }
  }
  if (state.auction?.sealedBids && typeof secret.sealedBid === 'number' && Number.isInteger(secret.sealedBid)) {
    const maxCash = Math.max(0, state.players[seat].money);
    if (secret.sealedBid > 0 && secret.sealedBid <= maxCash && state.auction.sealedBids[seat] === 0) {
      state.auction.sealedBids[seat] = secret.sealedBid;
      changed = true;
    }
  }
  return changed;
}

// Via d'uscita locale: trasforma la partita online bloccata in una partita sul dispositivo
// dove tutti gli altri giocatori umani diventano computer.
export function detachToLocalState(snapshot: GameState, ctx: GameContext, mySeat: number | null, seed: number): GameState {
  const { state } = rebuildHostState(snapshot, ctx, mySeat, seed);
  state.players = state.players.map((p) => {
    if (p.id === mySeat || p.isBot) return p;
    return {
      ...p,
      isBot: true,
      bot: p.bot ?? { level: 'normale', style: BOT_STYLES[p.id % BOT_STYLES.length].id },
    };
  });
  return state;
}
