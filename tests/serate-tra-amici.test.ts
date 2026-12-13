// Terzo giro di novità: serata a tempo, banchiere di turno, scambio giusto, obiettivi segreti,
// campionato tra amici, regole salvate, cronista e simboli dei quartieri.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import {
  applyAction,
  BANKER_TIP,
  createGame,
  dealSecretGoals,
  EVENING_MAX_ROUNDS,
  EVENING_MIN_ROUNDS,
  fairTrade,
  PRESETS,
  roundsForMinutes,
  SECRET_GOAL_BONUS,
  SECRET_GOAL_IDS,
  secretGoalMet,
  tradeVerdict,
  type GameContext,
  type GameState,
} from '../src/engine';
import { it as itMsgs } from '../src/i18n/it';
import { en } from '../src/i18n/en';
import { es } from '../src/i18n/es';
import { closeSeason, emptyLeague, LEAGUE_GAMES, LEAGUE_POINTS, leagueTable, parseLeague, recordLeagueGame } from '../src/ui/league';
import { addMyRules, MAX_MY_RULES, parseMyRules, removeMyRules } from '../src/ui/myRules';
import { commentary, CRON_BIG_RENT, CRON_TYPES, CRON_VARIANTS } from '../src/ui/commentator';
import { groupSymbol } from '../src/ui/view';
import { newGame, own } from './helpers';

const ctx: GameContext = { board, cards, rng: () => 0.5 };

describe('serata a tempo', () => {
  it('i giri dipendono dal tempo e da chi gioca, entro un minimo e un massimo', () => {
    expect(PRESETS.some((p) => p.id === 'serata')).toBe(true);
    expect(roundsForMinutes(60, 4, 0)).toBe(36);
    expect(roundsForMinutes(30, 4, 0)).toBeLessThan(roundsForMinutes(60, 4, 0));
    expect(roundsForMinutes(60, 2, 2)).toBeGreaterThan(roundsForMinutes(60, 4, 0));
    expect(roundsForMinutes(5, 8, 0)).toBe(EVENING_MIN_ROUNDS);
    expect(roundsForMinutes(600, 1, 0)).toBe(EVENING_MAX_ROUNDS);
  });
});

describe('obiettivi segreti', () => {
  it('si danno solo con la regola, senza cambiare dadi e mazzi', () => {
    const plain = createGame(['A', 'B', 'C'], ctx, {}, 77);
    const withGoals = createGame(['A', 'B', 'C'], ctx, { secretGoals: true }, 77);
    expect(plain.secretGoals).toBeUndefined();
    expect(withGoals.secretGoals).toHaveLength(3);
    expect(withGoals.rngState).toBe(plain.rngState);
    expect(withGoals.decks).toEqual(plain.decks);
    // carte diverse per ognuno, sempre le stesse con lo stesso seme
    expect(new Set(withGoals.secretGoals!.map((g) => g.id)).size).toBe(3);
    expect(dealSecretGoals(3, ctx, 77)).toEqual(withGoals.secretGoals);
  });

  it('chi completa il suo obiettivo lo scopre e incassa il premio una volta sola', () => {
    const s: GameState = newGame();
    s.rules.secretGoals = true;
    s.secretGoals = [{ id: 'stations2' }, { id: 'props7' }];
    own(s, 'fermata-nord', 0);
    const station = board.spaces.find((sp) => sp.type === 'station' && sp.id !== 'fermata-nord')!;
    own(s, station.id, 0);
    expect(secretGoalMet(s, ctx, 0, 'stations2')).toBe(true);
    s.phase = 'endTurn';
    const money = s.players[0].money;
    const next = applyAction(s, { type: 'endTurn' }, ctx);
    expect(next.players[0].money).toBe(money + SECRET_GOAL_BONUS);
    expect(next.secretGoals![0].doneRound).toBe(1);
    expect(next.log.some((l) => typeof l === 'object' && l.k === 'log.secretGoal.stations2')).toBe(true);
    expect(next.secretGoals![1].doneRound).toBeUndefined();
    // il premio non si ripete
    next.phase = 'endTurn';
    const again = applyAction(next, { type: 'endTurn' }, ctx);
    expect(again.players[0].money).toBe(next.players[0].money);
  });

  it('ogni obiettivo ha il suo testo e la sua riga del registro in tutte le lingue', () => {
    for (const id of SECRET_GOAL_IDS) {
      for (const key of [`goal.${id}`, `log.secretGoal.${id}`]) {
        for (const msgs of [itMsgs, en, es]) expect(msgs, key).toHaveProperty(key);
      }
    }
  });
});

describe('banchiere di turno', () => {
  function bankrupting(rule: boolean): GameState {
    const s = newGame(['Anna', 'Bruno', 'Carla']);
    s.rules.bankerRole = rule;
    s.players[0].money = -50;
    s.creditor = null;
    s.phase = 'endTurn';
    own(s, 'borgo-1', 1);
    return s;
  }

  it('chi fallisce per primo diventa banchiere e a ogni giro aiuta chi è più indietro', () => {
    let s = applyAction(bankrupting(true), { type: 'bankrupt' }, ctx);
    expect(s.banker).toBe(0);
    // Bruno ha una via, Carla no: la mancia va a Carla all'inizio del giro dopo
    expect(s.current).toBe(1);
    const carla = s.players[2].money;
    s.phase = 'endTurn';
    s = applyAction(s, { type: 'endTurn' }, ctx);
    expect(s.current).toBe(2);
    s.phase = 'endTurn';
    s = applyAction(s, { type: 'endTurn' }, ctx);
    expect(s.round).toBe(2);
    expect(s.players[2].money).toBe(carla + BANKER_TIP);
    expect(s.log.some((l) => typeof l === 'object' && l.k === 'log.bankerTip')).toBe(true);
  });

  it('senza la regola non c\'è banchiere', () => {
    const s = applyAction(bankrupting(false), { type: 'bankrupt' }, ctx);
    expect(s.banker).toBeUndefined();
  });
});

describe('scambio giusto', () => {
  function table(): GameState {
    const s = newGame();
    own(s, 'borgo-1', 0);
    own(s, 'borgo-2', 0);
    own(s, 'borgo-3', 1);
    s.players[0].money = 1500;
    s.players[1].money = 1500;
    return s;
  }

  it('il banchiere propone di comprare la via che manca a un prezzo che l\'altro accetta', () => {
    const s = table();
    const offer = fairTrade(s, ctx, 0);
    expect(offer).not.toBeNull();
    expect(offer!.to).toBe(1);
    expect(offer!.get.spaces).toEqual(['borgo-3']);
    expect(offer!.give.money).toBeGreaterThan(120);
    expect(tradeVerdict(s, ctx, { ...offer!, from: 0 })).toBe('fair');
  });

  it('un\'offerta troppo bassa ha il parere contrario, e senza scambi utili non propone niente', () => {
    const s = table();
    expect(tradeVerdict(s, ctx, { from: 0, to: 1, give: { money: 10, spaces: [] }, get: { money: 0, spaces: ['borgo-3'] } })).toBe('unfair');
    expect(fairTrade(newGame(), ctx, 0)).toBeNull();
  });
});

describe('campionato tra amici', () => {
  function finished(names: string[], bots: number[] = []): GameState {
    const s = createGame(names.map((name, i) => ({ name, isBot: bots.includes(i) })), ctx, {}, 3);
    s.phase = 'gameOver';
    s.winner = 1;
    return s;
  }

  it('punti per posizione tra le persone, i computer non contano', () => {
    const r = recordLeagueGame(emptyLeague(), finished(['Anna', 'Bruno', 'Robot'], [2]), ctx)!;
    expect(r.awarded[0]).toEqual({ name: 'Bruno', points: LEAGUE_POINTS[0] });
    expect(r.awarded).toHaveLength(2);
    expect(r.league.played).toBe(1);
    expect(leagueTable(r.league)[0].name).toBe('Bruno');
    // una sola persona: la partita non entra nel campionato
    expect(recordLeagueGame(emptyLeague(), finished(['Anna', 'Robot'], [1]), ctx)).toBeNull();
  });

  it('dopo l\'ultima partita della stagione la coppa va a chi è in testa', () => {
    let l = emptyLeague();
    let last = null;
    for (let i = 0; i < LEAGUE_GAMES; i++) {
      last = recordLeagueGame(l, finished(['Anna', 'Bruno']), ctx)!;
      l = last.league;
    }
    expect(last!.champion).toBe('Bruno');
    expect(l.season).toBe(2);
    expect(l.played).toBe(0);
    expect(l.cups.bruno.cups).toBe(1);
    expect(closeSeason(emptyLeague()).champion).toBeNull();
  });

  it('un salvataggio rovinato riparte da zero', () => {
    expect(parseLeague('rotto')).toEqual(emptyLeague());
    expect(parseLeague('{"season":3,"played":99,"rows":{"x":{"name":"Anna","points":"4"}}}')).toMatchObject({ season: 3, played: LEAGUE_GAMES, rows: { anna: { points: 4 } } });
  });
});

describe('regole salvate con un nome', () => {
  it('si aggiungono, si sostituiscono con lo stesso nome e si eliminano', () => {
    let list = addMyRules([], 'Casa mia', { events: true, rounds: '25' })!;
    list = addMyRules(list, 'casa mia', { events: false })!;
    expect(list).toEqual([{ name: 'casa mia', fields: { events: false } }]);
    for (let i = 1; i < MAX_MY_RULES; i++) list = addMyRules(list, `R${i}`, {})!;
    expect(addMyRules(list, 'Una di troppo', {})).toBeNull();
    expect(addMyRules(list, '   ', {})).toBeNull();
    expect(removeMyRules(list, 0)).toHaveLength(MAX_MY_RULES - 1);
  });

  it('i valori strani si scartano', () => {
    expect(parseMyRules('[{"name":"Ok","fields":{"events":true,"bad-key":1,"x":{}}}, {"nome":"no"}]')).toEqual([{ name: 'Ok', fields: { events: true } }]);
    expect(parseMyRules('non json')).toEqual([]);
  });
});

describe('il cronista', () => {
  it('commenta bancarotte, affitti enormi e quartieri completati', () => {
    const prev = newGame();
    const broke = structuredClone(prev);
    broke.players[0].bankrupt = true;
    expect(commentary(prev, broke, ctx)?.k).toMatch(/^cron\.bankrupt\.\d$/);

    const rent = structuredClone(prev);
    rent.log.push({ k: 'log.rent', p: { name: 'Anna', amount: CRON_BIG_RENT, owner: 'Bruno' } });
    rent.eventCount = (prev.eventCount ?? 0) + 1;
    expect(commentary(prev, rent, ctx)?.k).toMatch(/^cron\.bigRent\./);

    const small = structuredClone(prev);
    small.log.push({ k: 'log.rent', p: { name: 'Anna', amount: 20, owner: 'Bruno' } });
    small.eventCount = (prev.eventCount ?? 0) + 1;
    expect(commentary(prev, small, ctx)).toBeNull();

    const group = structuredClone(prev);
    for (const id of ['borgo-1', 'borgo-2', 'borgo-3']) own(group, id, 1);
    expect(commentary(prev, group, ctx)).toMatchObject({ p: { name: 'Bruno', group: 'borgo' } });
  });

  it('ogni frase esiste in tutte le lingue', () => {
    for (const type of CRON_TYPES) {
      for (let v = 1; v <= CRON_VARIANTS; v++) {
        for (const msgs of [itMsgs, en, es]) expect(msgs).toHaveProperty(`cron.${type}.${v}`);
      }
    }
  });
});

describe('simboli dei quartieri', () => {
  it('ogni quartiere del tabellone ha un simbolo diverso', () => {
    const symbols = board.groups.map((g) => groupSymbol(g.id));
    expect(symbols.every(Boolean)).toBe(true);
    expect(new Set(symbols).size).toBe(board.groups.length);
    expect(groupSymbol('non-esiste')).toBe('');
  });
});
