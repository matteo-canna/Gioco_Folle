// Partita in corso: stato attuale, stato iniziale con il registro delle azioni e "Annulla".
// Non tocca la pagina: l'interfaccia chiama questi metodi e poi ridisegna.
import { actingPlayer, applyAction, ensureCityRules, ensureSeatRules, isSeatAction, needsCityCode, fileBoard, fileBoardData, isUndoable, newSave, raiseMoney, readSave, SAVE_VERSION, type Action, type GameRules, type PlayerSetup, type SaveFile, type GameContext, type GameState } from '../engine';
import { board, boardChoice, cards, currentBoard, currentChoice, setBoard } from '../data';
import { adoptBoard } from './boardStore';
import { KEYS } from './prefs';
import { standings } from './summary';
import { get as getStored, safeRead, safeRemove, safeWrite, type StorageLike } from '../progression/safeStore';
import { SaveTabGuard } from '../progression/tabGuard';
import type { SaveCode } from '../contracts/cycle2';

export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

export interface RematchOptions {
  players?: PlayerSetup[];
  rules?: Partial<GameRules>;
  tipsOn?: boolean;
  seed?: number;
  daily?: string;
  boardId?: string;
  ctx?: GameContext;
  nextSeed?: () => number;
}

export interface RematchSetup {
  players: PlayerSetup[];
  rules: GameRules;
  tipsOn: boolean;
  seed: number;
  boardId: string;
  // posto precedente di ogni nuovo posto (ordine inverso della classifica finale)
  seatOrder: number[];
}

// Prepara la rivincita: stessi giocatori, aspetto, livello e carattere dei computer, tabellone e regole;
// seme nuovo e posti nell'ordine inverso della classifica finale (chi era ultimo parte primo).
export function rematchSetup(
  finalState: GameState,
  previousSetup: RematchOptions = {},
  gameCtx?: GameContext,
  seedFn: () => number = previousSetup.nextSeed ?? randomSeed,
): RematchSetup {
  const boardId = previousSetup.boardId ?? currentBoard();
  const resolvedBoard = boardChoice(boardId).data;
  const ctx: GameContext = gameCtx ?? previousSetup.ctx ?? { board: resolvedBoard, cards };
  const seatOrder = standings(finalState, ctx).slice().reverse();
  const players: PlayerSetup[] = seatOrder.map((oldId) => {
    const p = finalState.players[oldId];
    const prev = previousSetup.players?.[oldId];
    const isBot = prev?.isBot ?? p.isBot;
    const appearance = prev?.appearance ?? p.appearance;
    const bot = isBot ? (prev?.bot ?? p.bot) : undefined;
    return {
      name: prev?.name ?? p.name,
      isBot,
      ...(appearance ? { appearance: { ...appearance } } : {}),
      ...(bot ? { bot: { ...bot } } : {}),
    };
  });
  const rules: GameRules = { ...finalState.rules, ...(previousSetup.rules ?? {}) };
  const prevSeed = (previousSetup.seed ?? finalState.seed ?? 0) >>> 0;
  let seed = seedFn() >>> 0;
  if (seed === prevSeed) seed = ((seed + 1) >>> 0) || 1;
  return {
    players,
    rules,
    tipsOn: previousSetup.tipsOn ?? true,
    seed,
    boardId,
    seatOrder,
  };
}

export class GameSession {
  state: GameState | null = null;
  // stato iniziale e registro delle azioni: rigiocandoli si ottiene lo stato attuale
  initial: GameState | null = null;
  actions: Action[] = [];
  // stati da ripristinare con "Annulla" (solo azioni della persona di turno dopo l'ultimo lancio)
  private undoStack: { state: GameState; actions: number }[] = [];
  readonly tabGuard = new SaveTabGuard(KEYS.save);
  lastLoadCode: SaveCode = 'ok';
  lastSaveCode: SaveCode | 'conflict' = 'ok';

  constructor(
    private ctx: GameContext,
    private storage?: StorageLike | null,
  ) {}

  private store(): StorageLike | null {
    if (this.storage !== undefined) return this.storage;
    try {
      return localStorage;
    } catch {
      return null;
    }
  }

  // Il tabellone della partita: lo mette anche nel contesto, che è condiviso con l'interfaccia.
  // Un tabellone fatto con l'editor arriva coi suoi dati dentro il salvataggio.
  private useBoard(id?: string, data?: unknown): void {
    setBoard(adoptBoard(id, data));
    this.ctx.board = board;
  }

  // Riprende la partita salvata nel browser, se c'è (con recupero dalla copia ~prec).
  load(): SaveCode {
    const store = this.store();
    const res = safeRead(store, KEYS.save, {
      maxVersion: SAVE_VERSION,
      parse: (raw) => {
        try {
          // il tabellone va scelto prima di leggere lo stato: i dati servono già per completarlo
          this.useBoard(fileBoard(raw), fileBoardData(raw));
          // le partite salvate senza seme ricevono un generatore nuovo
          return readSave(raw, this.ctx, randomSeed());
        } catch {
          return null;
        }
      },
    });
    this.lastLoadCode = res.code;
    if (res.data) {
      this.open(res.data);
      this.tabGuard.remember(store ? getStored(store, KEYS.save) : null);
    } else if (res.code === 'ok') {
      this.tabGuard.remember(null);
    }
    return res.code;
  }

  // Apre una partita salvata con un nome o importata da un file.
  open(file: SaveFile): void {
    // una partita con le regole della campagna ha bisogno del loro codice (pezzo caricato a parte):
    // finché non arriva il motore rifiuta le mosse invece di giocare una partita diversa
    if (needsCityCode(file.state.rules)) void ensureCityRules();
    // il registro ha mosse del "giocatore uno" (nomi, posti, giocatori tolti): servono per rigiocarlo
    if (file.actions.some(isSeatAction)) void ensureSeatRules();
    this.useBoard(file.board, file.boardData);
    this.state = file.state;
    this.initial = file.initial;
    this.actions = file.actions;
    this.undoStack = [];
  }

  // La partita in corso come file da salvare o esportare.
  toFile(): SaveFile | null {
    if (!this.state || !this.initial) return null;
    const custom = currentChoice().custom ? { boardData: board } : {};
    return { version: SAVE_VERSION, initial: this.initial, actions: this.actions, state: this.state, board: currentBoard(), ...custom };
  }

  save(opts: { force?: boolean } = {}): SaveCode | 'conflict' {
    const store = this.store();
    if (!opts.force && this.tabGuard.hasConflict(store)) {
      this.lastSaveCode = 'conflict';
      return 'conflict';
    }
    const file = this.toFile();
    if (file) {
      const json = JSON.stringify(file);
      const res = safeWrite(store, KEYS.save, json, { maxVersion: SAVE_VERSION });
      this.lastSaveCode = res.code;
      if (res.code === 'ok' || res.code === 'unchanged') this.tabGuard.remember(json);
      return res.code;
    }
    const code = safeRemove(store, KEYS.save);
    this.lastSaveCode = code;
    if (code === 'ok' || code === 'unchanged') this.tabGuard.remember(null);
    return code;
  }

  start(state: GameState): void {
    ({ initial: this.initial, actions: this.actions } = newSave(state, currentBoard()));
    this.state = state;
    this.undoStack = [];
  }

  clear(): void {
    this.state = null;
    this.initial = null;
    this.actions = [];
    this.undoStack = [];
  }

  // Applica un'azione (lancia RuleError se non è valida) e restituisce lo stato precedente.
  apply(action: Action): GameState {
    const prev = this.state!;
    const actorBot = !!prev.players[actingPlayer(prev)].isBot;
    this.state = applyAction(prev, action, this.ctx);
    this.actions.push(action);
    const decksChanged =
      prev.decks.sorte.length !== this.state.decks.sorte.length ||
      prev.decks.quartiere.length !== this.state.decks.quartiere.length ||
      (prev.decks.cantiere?.length ?? 0) !== (this.state.decks.cantiere?.length ?? 0) ||
      prev.decks.sorte[0] !== this.state.decks.sorte[0] ||
      prev.decks.quartiere[0] !== this.state.decks.quartiere[0] ||
      prev.decks.cantiere?.[0] !== this.state.decks.cantiere?.[0];
    const drewCardOrRandom =
      this.state.rngState !== prev.rngState ||
      this.state.pendingCard !== prev.pendingCard ||
      decksChanged;
    // si può annullare solo quello che fa una persona dopo l'ultimo lancio, senza aver pescato carte
    if (!actorBot && isUndoable(action) && !drewCardOrRandom) {
      this.undoStack.push({ state: prev, actions: this.actions.length - 1 });
    } else {
      this.undoStack = [];
    }
    return prev;
  }

  // Vende case e ipoteca, come farebbe il computer, finché il debito è coperto. Si annulla in un colpo.
  coverDebt(): void {
    if (!this.state) return;
    this.undoStack.push({ state: this.state, actions: this.actions.length });
    let s = this.state;
    for (let i = 0; i < 200 && s.players[s.current].money < 0; i++) {
      const step = raiseMoney(s, this.ctx);
      if (!step) break;
      s = applyAction(s, step, this.ctx);
      this.actions.push(step);
    }
    this.state = s;
  }

  get canUndo(): boolean {
    const s = this.state;
    return !!s && this.undoStack.length > 0 && !s.players[actingPlayer(s)].isBot && s.phase !== 'gameOver';
  }

  // Torna allo stato prima dell'ultima azione annullabile.
  undo(): boolean {
    const last = this.undoStack.pop();
    if (!last) return false;
    this.state = last.state;
    this.actions.length = last.actions;
    return true;
  }
}
