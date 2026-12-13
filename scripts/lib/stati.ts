// Stati di prova del ciclo 3 (L12): una situazione per ogni schermata, ricavata giocando partite
// con semi fissi fino al primo momento che la mostra. Stesso codice per lo script che scrive i file
// (npm run stati) e per la prova che controlla che i file siano ancora quelli (tests/stati.test.ts).
//
// Ogni stato è un file JSON in tests/fixtures/ciclo3/<nome>.json:
//   { nome, descrizione, punto, localStorage: { chiave: testo }, sessionStorage?: { chiave: testo }, telefono? }
// Le partite sono salvataggi v2 completi (stato iniziale + registro + stato), così si rigiocano.
// e2e/stati.ts li carica nel browser (loadFixture) senza pulsanti di prova nell'app.
import { boardChoice, cards } from '../../src/data';
import { actingPlayer, applyAction, chooseBotAction, completeGroups, createGame, openRound, SAVE_VERSION, type Action, type GameContext, type GameRules, type GameState, type PlayerSetup, type SaveFile } from '../../src/engine';
import { createStageGame, emptyCampaign, evaluateStage, medalFor, recordStage, setCurrentStage, STAGES } from '../../src/progression/campaign';
import { EXERCISES, exerciseStart } from '../../src/analysis/training';
import { forecast } from '../../src/analysis/forecast';
import { resumePoint, serializeResume, tableRecord, localRecord } from '../../src/progression/resume';
import '../../src/engine/cityRules';

export const FIXTURE_VERSION = 1;

export interface Fixture {
  nome: string;
  descrizione: string;
  // dove si è fermata la partita (resumePoint), se è una partita
  punto: string | null;
  localStorage: Record<string, string>;
  sessionStorage?: Record<string, string>;
  // per gli stati con un telefono: chiave e posto del telefono (vedi e2e/stati.ts, openPhone)
  telefono?: { key: string; seat: number; code: string };
}

const SAVE_KEY = 'sdrogopoli-partita';
const RESUME_KEY = 'sdrogopoli-ripresa';
const CAMPAIGN_KEY = 'sdrogopoli-campagna';
const HOST_TABLE = 'sdrogopoli-tavolo-oste';
// niente benvenuto né guida: si vede subito lo stato
const BASE: Record<string, string> = { 'sdrogopoli-benvenuto': '1', 'sdrogopoli-tutorial': '{"on":false}' };

const ctxFor = (board: string): GameContext => ({ board: boardChoice(board).data, cards });

function people(n: number, humans = 1): PlayerSetup[] {
  const names = ['Ada', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Gina', 'Ivo'];
  const levels = ['normale', 'facile', 'difficile'] as const;
  return names.slice(0, n).map((name, i) => (i < humans ? { name } : { name, isBot: true, bot: { level: levels[i % 3], style: 'equilibrato' as const } }));
}

interface Played {
  initial: GameState;
  actions: Action[];
  state: GameState;
}

// Gioca (tutti i posti con le scelte del computer) finché `stop` non è vero. null se non succede.
function playUntil(initial: GameState, ctx: GameContext, stop: (s: GameState, i: number) => boolean, max = 6000): Played | null {
  let s = initial;
  const actions: Action[] = [];
  for (let i = 0; i < max; i++) {
    if (stop(s, i)) return { initial, actions, state: s };
    if (s.phase === 'gameOver') return null;
    const a = chooseBotAction(s, ctx);
    s = applyAction(s, a, ctx);
    actions.push(a);
  }
  return null;
}

// Prova semi diversi finché una partita arriva alla situazione.
function find(board: string, make: (seed: number, ctx: GameContext) => GameState, stop: (s: GameState, i: number, ctx: GameContext) => boolean, seeds = 60): Played & { board: string } {
  const ctx = ctxFor(board);
  for (let seed = 1; seed <= seeds; seed++) {
    const p = playUntil(make(seed, ctx), ctx, (s, i) => stop(s, i, ctx));
    if (p) return { ...p, board };
  }
  throw new Error(`nessuna partita arriva alla situazione (${board})`);
}

const newGame = (players: PlayerSetup[], rules: Partial<GameRules> = {}) => (seed: number, ctx: GameContext) => openRound(createGame(players, ctx, rules, 7000 + seed), ctx);

function saveOf(p: Played & { board: string }): SaveFile {
  return { version: SAVE_VERSION, initial: p.initial, actions: p.actions, state: p.state, board: p.board };
}

function gameFixture(nome: string, descrizione: string, p: Played & { board: string }, extra: Partial<Fixture> = {}): Fixture {
  const ctx = ctxFor(p.board);
  return {
    nome,
    descrizione,
    punto: resumePoint(p.state, ctx),
    localStorage: { ...BASE, [SAVE_KEY]: JSON.stringify(saveOf(p)), [RESUME_KEY]: serializeResume(localRecord('local', p.board, p.initial, p.actions, p.state, 0)), ...extra.localStorage },
    ...(extra.sessionStorage ? { sessionStorage: extra.sessionStorage } : {}),
    ...(extra.telefono ? { telefono: extra.telefono } : {}),
  };
}

const mine = (s: GameState) => actingPlayer(s) === 0 && s.phase !== 'gameOver';
const CITY: Partial<GameRules> = { projects: true, chains: true };

// Tutti gli stati, in ordine. Deterministico: stessi file a ogni giro.
export function buildFixtures(): Fixture[] {
  const out: Fixture[] = [];
  const four = people(4);
  const add = (f: Fixture) => out.push(f);

  add(gameFixture('inizio', 'Partita appena iniziata: tocca alla persona lanciare i dadi.', find('lago', newGame(four), (_s, i) => i === 0)));
  add(gameFixture('asta', "Asta in corso: tocca alla persona offrire o passare.", find('lago', newGame(four), (s) => s.phase === 'auction' && mine(s))));
  add(gameFixture('scambio-aperto', 'Un computer propone uno scambio alla persona: deve rispondere.', find('alpi', newGame(four), (s) => !!s.trade && s.trade.to === 0 && s.trade.from !== 0)));
  add(gameFixture('carta', 'Carta pescata con una scelta da fare.', find('venti', newGame(four), (s) => s.phase === 'cardChoice' && mine(s), 120)));
  add(gameFixture('caserma', 'La persona è in Caserma e tocca a lei.', find('lago', newGame(four), (s) => s.players[0].inJail && mine(s) && s.phase === 'roll')));
  add(gameFixture('costruzione', 'La persona ha un quartiere completo e può costruire.', find('alpi', newGame(four), (s, _i, ctx) => mine(s) && completeGroups(s, ctx, 0) > 0 && chooseBotAction(s, ctx).type === 'build', 120)));
  // progetti: una fase aperta per ogni stadio, nel turno della persona
  for (const stage of [0, 1, 2, 3]) {
    add(
      gameFixture(
        `progetto-fase-${stage}`,
        ['Progetti cittadini: la prima fase di un progetto è in corso.', 'Progetti cittadini: un progetto con la prima fase completata e la seconda in corso.', 'Progetti cittadini: un progetto con due fasi completate e la terza in corso.', 'Un progetto cittadino completato (tutte e tre le fasi).'][stage],
        find('lago', newGame(four, CITY), (s) => mine(s) && (s.phase === 'roll' || s.phase === 'endTurn') && Object.values(s.projects ?? {}).some((p) => (stage === 3 ? p.completed : p.stage === stage && p.progress > 0)), 120),
      ),
    );
  }
  add(gameFixture('catena-scelta', 'Catena di conseguenze: la persona deve scegliere.', find('venti', newGame(four, CITY), (s, _i, ctx) => mine(s) && resumePoint(s, ctx) === 'chain', 120)));
  add(
    gameFixture(
      'previsione-deficit',
      'Previsione dei soldi: la persona rischia di finire sotto zero nei prossimi giri.',
      find('alpi', newGame(four), (s, i, ctx) => i % 7 === 0 && mine(s) && s.round > 6 && forecast(s, ctx, 0, { samples: 24 }).bands[0].deficit >= 0.3, 120),
    ),
  );
  add(gameFixture('debito', 'La persona è sotto zero: deve trovare i soldi o dichiarare fallimento.', find('lago', newGame(four), (s) => s.players[0].money < 0 && mine(s), 200)));
  add(gameFixture('fallimento', 'Un giocatore è appena fallito.', find('venti', newGame(four), (s) => s.players.some((p) => p.bankrupt) && s.phase !== 'gameOver', 120)));
  // fine partita, per tipo di vittoria
  add(gameFixture('fine-ultimo-rimasto', 'Fine partita: vince chi resta, gli altri sono falliti.', find('lago', newGame(people(3)), (s) => s.phase === 'gameOver' && !s.winReason && s.players.filter((p) => !p.bankrupt).length === 1, 200)));
  add(gameFixture('fine-giri', 'Fine partita allo scadere dei giri: vince il patrimonio più alto.', find('alpi', newGame(four, { maxRounds: 12 }), (s) => s.phase === 'gameOver' && !s.winReason && s.players.filter((p) => !p.bankrupt).length > 1)));
  add(gameFixture('fine-patrimonio', 'Fine partita: obiettivo di patrimonio raggiunto.', find('venti', newGame(four, { goalWorth: 2500 }), (s) => s.phase === 'gameOver' && s.winReason === 'worth')));
  add(gameFixture('fine-quartieri', 'Fine partita: obiettivo di quartieri completi raggiunto.', find('lago', newGame(four, { goalGroups: 2 }), (s) => s.phase === 'gameOver' && s.winReason === 'groups', 200)));
  add(gameFixture('otto-giocatori', 'Otto giocatori a metà partita (due persone e sei computer).', find('alpi', newGame(people(8, 2)), (s) => s.round >= 8 && mine(s) && s.phase === 'roll')));

  // replay lungo: una partita intera senza limite di giri, finita
  const long = find('venti', newGame(four), (s, i) => s.phase === 'gameOver' && i >= 1500, 200);
  add(gameFixture('replay-lungo', `Partita lunga finita (${long.actions.length} mosse): per il replay e i momenti chiave.`, long));

  // campagna: tappa in corso e campagna finita
  {
    const ctx = ctxFor('lago');
    const initial = createStageGame('lago-1', ctx, 'Ada');
    const p = playUntil(initial, ctx, (s, i) => i >= 120 && mine(s) && s.phase === 'roll')!;
    const save: SaveFile = { version: SAVE_VERSION, initial: p.initial, actions: p.actions, state: p.state, board: 'lago' };
    const progress = setCurrentStage(emptyCampaign(), 'lago-1', save);
    add({
      nome: 'campagna-in-corso',
      descrizione: 'Campagna: prima tappa del Lago a metà partita.',
      punto: resumePoint(p.state, ctx),
      localStorage: { ...BASE, [CAMPAIGN_KEY]: JSON.stringify(progress), [SAVE_KEY]: JSON.stringify(save), [RESUME_KEY]: serializeResume(localRecord('campaign', 'lago', p.initial, p.actions, p.state, 0, { stageId: 'lago-1' })) },
    });
    // tutte le tappe registrate come completate con l'esito di una partita giocata (oro solo se
    // davvero raggiunto): si gioca ogni tappa una volta con le scelte del computer
    let done = emptyCampaign();
    for (const def of STAGES) {
      const c = ctxFor(def.boardId);
      const start = createStageGame(def.id, c, 'Ada');
      const played = playUntil(start, c, (s) => s.phase === 'gameOver', 8000);
      const actions = played?.actions ?? [];
      const outcome = evaluateStage(def, start, actions, c);
      done = recordStage(done, { ...outcome, main: true, finished: true, medal: medalFor(true, outcome.optional) }, `stato-${def.id}`);
    }
    add({ nome: 'campagna-finita', descrizione: 'Campagna finita: tutte le tappe completate, nessuna tappa in corso.', punto: null, localStorage: { ...BASE, [CAMPAIGN_KEY]: JSON.stringify(setCurrentStage(done, null)) } });
  }

  // allenamento: la domanda del primo esercizio
  {
    const def = EXERCISES[0];
    const ctx = ctxFor(def.boardId);
    const state = exerciseStart(def, ctx);
    add({
      nome: 'allenamento',
      descrizione: `Allenamento: esercizio ${def.id}, la persona deve scegliere.`,
      punto: resumePoint(state, ctx),
      localStorage: { ...BASE, [RESUME_KEY]: serializeResume(localRecord('training', def.boardId, state, [], state, 0, { exerciseId: def.id })) },
    });
  }

  // telefoni: tavolo sullo stesso schermo con un telefono al posto 1, collegato o scollegato
  {
    const p = find('lago', newGame(four.map((x, i) => (i === 1 ? { name: x.name } : x))), (s, i) => i >= 40 && actingPlayer(s) === 0 && s.phase === 'roll');
    const code = 'statoprova1';
    const snap = { state: p.state, moves: p.actions.length, keys: [['chiave-telefono-1', 1]] as [string, number][], limitMs: null, hostSeat: 0, boardId: 'lago', phoneSeats: [1] };
    const table = JSON.stringify({ code, snap });
    for (const connected of [true, false]) {
      add({
        nome: connected ? 'telefono-collegato' : 'telefono-scollegato',
        descrizione: connected
          ? 'Stesso schermo con un telefono al posto 1: aprire il telefono con openPhone (serve la rete WebRTC).'
          : 'Stesso schermo con un telefono al posto 1 che si è scollegato: il posto lo gioca lo schermo.',
        punto: resumePoint(p.state, ctxFor('lago')),
        // la partita salvata serve anche senza rete: il tavolo non si riapre e lo schermo la riprende da solo
        localStorage: { ...BASE, [SAVE_KEY]: JSON.stringify(saveOf(p)), [RESUME_KEY]: serializeResume(tableRecord('phones', code, snap, 0, { initial: p.initial, actions: p.actions })) },
        sessionStorage: { [HOST_TABLE]: table },
        ...(connected ? { telefono: { key: 'chiave-telefono-1', seat: 1, code } } : {}),
      });
    }
  }
  return out;
}

export const FIXTURE_DIR = 'tests/fixtures/ciclo3';
