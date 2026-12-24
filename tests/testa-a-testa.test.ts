// Prove delle statistiche "Testa a testa" tra amici (C1):
// nomi uguali con maiuscole diverse, affitti reciproci e scambi solo in avanti, serie,
// partite abbandonate ignorate, account separati e importazione/unione del profilo.
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, type Action, type GameState } from '../src/engine';
import { board, cards } from '../src/data';
import { createPairwiseTracker, extractPairwiseFromFrames, mergeHeadToHead, parseHeadToHead, recordHeadToHead, recordMovePairwise } from '../src/progression/headToHead';
import { emptyProfile, updateProfile } from '../src/ui/achievements';
import { mergeProgress, parseProfileFile, profileFile } from '../src/ui/profile';
import { emptyProgress, parseProgress, KEYS } from '../src/ui/prefs';
import { applyBundle, snapshot } from '../src/progression/accounts';
import type { StorageLike } from '../src/progression/safeStore';
import { ctxWith, indexOf, own } from './helpers';

class FakeStore implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

function finishedGame(names: string[], winner: number): GameState {
  const s = createGame(names, { board, cards }, { maxRounds: 10 }, 11);
  s.phase = 'gameOver';
  s.winner = winner;
  s.round = 10;
  return s;
}

describe('statistiche testa a testa tra amici (C1)', () => {
  it('accorpa nomi uguali con maiuscole e spazi diversi e aggiorna vittorie e serie', () => {
    const d1 = new Date('2026-12-20T12:00:00Z');
    const d2 = new Date('2026-12-21T12:00:00Z');
    const d3 = new Date('2026-12-22T12:00:00Z');

    let h2h = recordHeadToHead(undefined, finishedGame(['Ada', 'Marco'], 0), 0, undefined, d1);
    h2h = recordHeadToHead(h2h, finishedGame(['Ada', '  MARCO '], 0), 0, undefined, d2);
    expect(Object.keys(h2h!)).toEqual(['marco']);
    expect(h2h!.marco).toMatchObject({ games: 2, wins: 2, losses: 0, streak: 2, rentPaid: 0, rentReceived: 0, trades: 0 });

    // Terza partita: vince Marco → serie si inverte a -1
    h2h = recordHeadToHead(h2h, finishedGame(['Ada', 'marco'], 1), 0, undefined, d3);
    expect(h2h!.marco).toMatchObject({ name: 'marco', games: 3, wins: 2, losses: 1, streak: -1 });

    // Anche parseHeadToHead accorpa eventuali chiavi doppie con maiuscole diverse
    const parsed = parseHeadToHead({
      Marco: { name: 'Marco', games: 2, wins: 1, losses: 1, rentPaid: 50, rentReceived: 80, trades: 1, streak: 1, lastDate: '2026-12-20' },
      MARCO: { name: 'MARCO', games: 1, wins: 1, losses: 0, rentPaid: 20, rentReceived: 40, trades: 0, streak: 2, lastDate: '2026-12-22' },
    });
    expect(Object.keys(parsed!)).toEqual(['marco']);
    expect(parsed!.marco).toMatchObject({ games: 3, wins: 2, losses: 1, rentPaid: 70, rentReceived: 120, trades: 1, streak: 2 });
  });

  it('conta affitti reciproci e scambi solo sulle mosse registrate in avanti', () => {
    const s0 = createGame(['Ada', 'Bea'], { board, cards }, {}, 1);
    own(s0, 'borgo-1', 1); // di Bea
    own(s0, 'borgo-2', 0); // di Ada
    s0.players[0].position = indexOf('borgo-1') - 4;
    const s1 = applyAction(s0, { type: 'roll' }, ctxWith(2, 2)); // Ada atterra su borgo-1 e paga affitto a Bea
    const rentPaidByAda = s1.stats[0].rentPaid;
    expect(rentPaidByAda).toBeGreaterThan(0);

    // Scambio tra Ada e Bea
    const s2 = applyAction(s1, { type: 'proposeTrade', offer: { to: 1, give: { money: 50, spaces: [] }, get: { money: 0, spaces: ['borgo-1'] } } }, ctxWith());
    const s3 = applyAction(s2, { type: 'acceptTrade' }, ctxWith());

    const frames = [s0, s1, s2, s3];
    const actions: Action[] = [
      { type: 'roll' },
      { type: 'proposeTrade', offer: { to: 1, give: { money: 50, spaces: [] }, get: { money: 0, spaces: ['borgo-1'] } } },
      { type: 'acceptTrade' },
    ];
    const pairwise = extractPairwiseFromFrames(frames, actions);
    expect(pairwise.rent['0:1']).toBe(rentPaidByAda);
    expect(pairwise.rent['1:0']).toBeUndefined();
    expect(pairwise.trades['0:1']).toBe(1);

    // Verifica anche aggiornamento live con recordMovePairwise
    const live = createPairwiseTracker();
    recordMovePairwise(live, s0, s1, actions[0]);
    recordMovePairwise(live, s2, s3, actions[2]);
    expect(live).toEqual(pairwise);

    const end = structuredClone(s3);
    end.phase = 'gameOver';
    end.winner = 0;
    const h2h = recordHeadToHead(undefined, end, 0, pairwise, new Date('2026-12-24T10:00:00Z'));
    expect(h2h!.bea).toMatchObject({
      games: 1,
      wins: 1,
      losses: 0,
      rentPaid: rentPaidByAda,
      rentReceived: 0,
      trades: 1,
      streak: 1,
    });
  });

  it('ignora le partite abbandonate (non finite) e quelle con giocatori tolti a mano', () => {
    const ongoing = createGame(['Ada', 'Bea'], { board, cards }, {}, 5);
    expect(ongoing.phase).not.toBe('gameOver');
    expect(recordHeadToHead(undefined, ongoing, 0)).toBeUndefined();

    const removed = finishedGame(['Ada', 'Bea'], 0);
    removed.players[1].left = true;
    expect(recordHeadToHead(undefined, removed, 0)).toBeUndefined();

    // Non conta nemmeno i computer (solo amici umani)
    const vsBot = createGame(
      [
        { name: 'Ada', isBot: false },
        { name: 'Computer 1', isBot: true },
      ],
      { board, cards },
      {},
      7,
    );
    vsBot.phase = 'gameOver';
    vsBot.winner = 0;
    expect(recordHeadToHead(undefined, vsBot, 0)).toBeUndefined();
  });

  it('rispetta i profili esportati/importati e l\'isolamento tra account', () => {
    const ctx = { board, cards };
    const p1 = emptyProgress();
    const g1 = finishedGame(['Ada', 'Luca'], 0);
    const pw1 = createPairwiseTracker();
    pw1.rent['0:1'] = 120;
    pw1.rent['1:0'] = 240;
    pw1.trades['0:1'] = 2;
    p1.profile = updateProfile(emptyProfile(), { state: g1, ctx, seat: 0, stats: g1.stats[0], online: false }, 'classica', 'lago', new Date('2026-12-20T12:00:00Z'), { pairwise: pw1 });

    // Esportazione e reimportazione
    const exportedText = JSON.stringify(profileFile(p1));
    const reimported = parseProfileFile(exportedText, parseProgress);
    expect(reimported?.profile.headToHead?.luca).toMatchObject({ games: 1, wins: 1, rentPaid: 120, rentReceived: 240, trades: 2, streak: 1 });

    // Unione con un secondo profilo (maiuscole diverse per Luca + nuovo amico Sara)
    const p2 = emptyProgress();
    const g2 = finishedGame(['Ada', 'LUCA', 'Sara'], 1);
    const pw2 = createPairwiseTracker();
    pw2.rent['0:1'] = 80;
    pw2.trades['0:1'] = 1;
    p2.profile = updateProfile(emptyProfile(), { state: g2, ctx, seat: 0, stats: g2.stats[0], online: false }, 'classica', 'lago', new Date('2026-12-23T12:00:00Z'), { pairwise: pw2 });

    const merged = mergeProgress(reimported!, p2);
    expect(merged.profile.headToHead?.luca).toMatchObject({ games: 2, wins: 1, losses: 1, rentPaid: 200, rentReceived: 240, trades: 3, streak: -1 });
    expect(merged.profile.headToHead?.sara).toMatchObject({ games: 1, wins: 0, losses: 0, streak: 0 });
    expect(mergeHeadToHead(undefined, undefined)).toBeUndefined();

    // Isolamento tra account: i dati stanno dentro sdrogopoli-profilo (spostato da snapshot/applyBundle)
    const store = new FakeStore();
    store.setItem(KEYS.profile, JSON.stringify(merged));
    const accA = snapshot(store);
    applyBundle(store, {}); // passa a un account vuoto B
    expect(parseProgress(store.getItem(KEYS.profile)).profile.headToHead).toBeUndefined();
    applyBundle(store, accA); // torna all'account A
    expect(parseProgress(store.getItem(KEYS.profile)).profile.headToHead?.luca?.games).toBe(2);
  });

  it('a squadre la vittoria vale per tutta la squadra e il compagno non è un avversario', () => {
    const s = createGame(['Ada', 'Bea', 'Ciro', 'Dora'], { board, cards }, { teams: true, maxRounds: 10 }, 3);
    s.phase = 'gameOver';
    s.winner = 2; // Ciro, compagno di Ada
    const ada = recordHeadToHead(undefined, s, 0)!;
    expect(ada.ciro).toMatchObject({ games: 1, wins: 0, losses: 0, streak: 0 });
    expect(ada.bea).toMatchObject({ games: 1, wins: 1, losses: 0, streak: 1 });
    expect(ada.dora).toMatchObject({ games: 1, wins: 1, losses: 0, streak: 1 });
    const bea = recordHeadToHead(undefined, s, 1)!;
    expect(bea.ada).toMatchObject({ wins: 0, losses: 1, streak: -1 });
    expect(bea.dora).toMatchObject({ games: 1, wins: 0, losses: 0 });
  });

  it('un nome come "constructor" è un amico come gli altri', () => {
    expect(recordHeadToHead(undefined, finishedGame(['Ada', 'constructor'], 0), 0)!.constructor).toMatchObject({ games: 1, wins: 1 });
    const saved = parseHeadToHead(JSON.parse('{"constructor":{"name":"constructor","games":2,"wins":1}}'));
    expect(saved!.constructor).toMatchObject({ games: 2, wins: 1 });
  });
});
