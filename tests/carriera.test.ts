// Carriera: XP, livelli, statistiche per mappa, missioni settimanali, premi estetici,
// niente doppioni (stesso salvataggio, stesso profilo reimportato) e profili vecchi.
import { describe, expect, it } from 'vitest';
import { board, cards } from '../src/data';
import { applyAction, chooseBotAction, createGame, emptyStats, seededRng, type GameContext, type GameState } from '../src/engine';
import { careerGameKey, careerSummary, emptyCareer, gameXp, levelFor, mergeCareer, parseCareer, recordCareerGame, xpForLevel, type CareerGameInput } from '../src/progression/career';
import { cosmeticKind, earnedCosmetics, mapBadgeId, COSMETICS, MAP_BADGE_GAMES } from '../src/progression/cosmetics';
import { applyGameToWeek, missionsForWeek, rollWeek, weekId, weeklyView, WEEKLY_MISSIONS } from '../src/progression/weekly';
import { emptyProfile, updateProfile } from '../src/ui/achievements';
import { emptyProgress, parseProgress, type Progress } from '../src/ui/prefs';
import { mergeProgress, parseProfileFile, profileFile } from '../src/ui/profile';

const ctx: GameContext = { board, cards };

function finished(seed = 3, rounds = 8): GameState {
  const c: GameContext = { board, cards, rng: seededRng(seed) };
  let s = createGame(['Anna', 'Bruno'].map((name) => ({ name, isBot: true, bot: { level: 'normale' as const, style: 'equilibrato' as const } })), c, { maxRounds: rounds }, seed);
  while (s.phase !== 'gameOver') s = applyAction(s, chooseBotAction(s, c), c);
  s.players[0].isBot = false;
  delete s.players[0].bot;
  return s;
}

function input(state: GameState, extra: Partial<CareerGameInput> = {}): CareerGameInput {
  return { state, ctx, seat: 0, stats: state.stats[0] ?? emptyStats(), boardId: 'lago', now: new Date('2026-12-12T12:00:00Z'), offsetMinutes: 60, ...extra };
}

describe('settimane', () => {
  it('settimana ISO, anche a cavallo dell\'anno', () => {
    expect(weekId(new Date('2026-12-12T12:00:00Z'))).toBe('2026-W50');
    expect(weekId(new Date('2026-01-01T12:00:00Z'))).toBe('2026-W01');
    // il 1° gennaio 2027 è venerdì: appartiene all'ultima settimana del 2026
    expect(weekId(new Date('2027-01-01T12:00:00Z'))).toBe('2026-W53');
    expect(weekId(new Date('2027-01-04T12:00:00Z'))).toBe('2027-W01');
    expect(weekId(new Date('2024-12-30T12:00:00Z'))).toBe('2025-W01');
  });

  it('il lunedì inizia a mezzanotte dell\'ora locale', () => {
    const late = new Date('2026-12-13T23:30:00Z'); // domenica 23:30 UTC = lunedì 00:30 in Italia
    expect(weekId(late)).toBe('2026-W50');
    expect(weekId(late, 60)).toBe('2026-W51');
  });

  it('tre missioni diverse, sempre le stesse per la stessa settimana', () => {
    const a = missionsForWeek('2026-W50');
    expect(a).toHaveLength(3);
    expect(new Set(a.map((m) => m.id)).size).toBe(3);
    expect(missionsForWeek('2026-W50')).toEqual(a);
    // nell'arco di un anno escono tutte le missioni del catalogo
    const seen = new Set<string>();
    for (let w = 1; w <= 52; w++) for (const m of missionsForWeek(`2027-W${String(w).padStart(2, '0')}`)) seen.add(m.id);
    expect(seen.size).toBe(WEEKLY_MISSIONS.length);
  });

  it('cambio di settimana: si riparte da zero, una settimana vecchia non cancella', () => {
    const game = { won: true, groups: 2, rentReceived: 3000, built: 12, trades: 3, bought: 9, doubles: 6, worth: 5000 };
    const first = applyGameToWeek(undefined, '2026-W50', game);
    expect(first.completed).toHaveLength(3);
    // stessa settimana: niente seconda volta
    expect(applyGameToWeek(first.state, '2026-W50', game).completed).toHaveLength(0);
    // settimana dopo: si riparte
    expect(rollWeek(first.state, '2026-W51').progress).toEqual({});
    expect(applyGameToWeek(first.state, '2026-W51', game).completed).toHaveLength(3);
    // orologio indietro: la settimana salvata resta
    expect(rollWeek(first.state, '2026-W49').week).toBe('2026-W50');
    expect(applyGameToWeek(first.state, '2026-W49', game).completed).toEqual([]);
    // passaggio d'anno
    expect(applyGameToWeek(first.state, '2027-W01', game).state.week).toBe('2027-W01');
    expect(weeklyView(first.state, '2026-W50').every((m) => m.done)).toBe(true);
  });
});

describe('carriera', () => {
  it('livelli con soglie semplici', () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 100, 300, 600, 1000]);
    expect(levelFor(0)).toBe(1);
    expect(levelFor(99)).toBe(1);
    expect(levelFor(100)).toBe(2);
    expect(levelFor(10 ** 9)).toBe(50);
  });

  it('una partita dà XP, statistiche della mappa e avanza le missioni', () => {
    const s = finished();
    const { career, gain } = recordCareerGame(undefined, input(s));
    expect(gain.counted).toBe(true);
    expect(gain.xp).toBeGreaterThanOrEqual(gameXp(input(s)));
    const sum = careerSummary(career);
    expect(sum.xp).toBe(gain.xp);
    expect(sum.maps.lago.games).toBe(1);
    expect(career.weekly?.week).toBe('2026-W50');
    expect(career.last?.gain).toEqual(gain);
  });

  it('niente XP a computer, spettatori, replay e partite non finite', () => {
    const s = finished();
    expect(recordCareerGame(undefined, input(s, { seat: 1 })).gain.counted).toBe(false);
    expect(recordCareerGame(undefined, input(s, { spectator: true })).gain.counted).toBe(false);
    expect(recordCareerGame(undefined, input(s, { replay: true })).gain.counted).toBe(false);
    const open = createGame(['Anna', 'Bruno'], { board, cards, rng: () => 0.5 });
    expect(recordCareerGame(undefined, input(open)).gain.counted).toBe(false);
  });

  it('riprendere lo stesso salvataggio o riaprire il riepilogo non duplica', () => {
    const s = finished();
    const once = recordCareerGame(undefined, input(s)).career;
    const again = recordCareerGame(once, input(structuredClone(s)));
    expect(again.gain.counted).toBe(false);
    expect(careerSummary(again.career).xp).toBe(careerSummary(once).xp);
    expect(careerGameKey(s, 0)).toBe(careerGameKey(structuredClone(s), 0));
    // una partita diversa invece conta
    const other = recordCareerGame(once, input(finished(9)));
    expect(other.gain.counted).toBe(true);
  });

  it('statistiche per qualunque tabellone, anche dell\'editor', () => {
    let c = recordCareerGame(undefined, input(finished(1), { boardId: 'mio-tabellone' })).career;
    c = recordCareerGame(c, input(finished(2), { boardId: 'alpi' })).career;
    expect(Object.keys(careerSummary(c).maps).sort()).toEqual(['alpi', 'mio-tabellone']);
  });

  it('premi estetici con id stabili e distintivi di mappa', () => {
    expect(new Set(COSMETICS.map((c) => c.id)).size).toBe(COSMETICS.length);
    expect(earnedCosmetics(3, 0, 0, {})).toEqual(['acc-cappello-paglia', 'abito-elegante']);
    expect(earnedCosmetics(1, 3, 1, { venti: MAP_BADGE_GAMES })).toEqual(['trofeo-settimana-1', 'distintivo-missioni-3', mapBadgeId('venti')]);
    expect(cosmeticKind('distintivo-mappa-qualunque')).toBe('distintivo');
    expect(cosmeticKind('abito-oro')).toBe('abito');
    expect(cosmeticKind('niente')).toBeNull();
    // si ottengono giocando, una volta sola
    let c = emptyCareer();
    const got: string[] = [];
    for (let i = 0; i < 12; i++) {
      const r = recordCareerGame(c, input(finished(20 + i), { now: new Date(Date.UTC(2026, 0, 5 + i * 7)) }));
      c = r.career;
      got.push(...r.gain.rewards);
    }
    expect(got.length).toBeGreaterThan(0);
    expect(new Set(got).size).toBe(got.length);
    expect(c.rewards).toEqual(got);
  });

  it('unire due carriere: reimportare non raddoppia, un altro dispositivo somma', () => {
    const a = recordCareerGame(undefined, input(finished(4))).career;
    expect(careerSummary(mergeCareer(a, a)).xp).toBe(careerSummary(a).xp);
    const b = recordCareerGame(undefined, input(finished(5), { boardId: 'alpi' })).career;
    const ab = mergeCareer(a, b)!;
    expect(careerSummary(ab).xp).toBe(careerSummary(a).xp + careerSummary(b).xp);
    expect(ab.source).toBe(a.source);
    // reimportare dopo l'unione non cambia nulla
    expect(careerSummary(mergeCareer(ab, b)).xp).toBe(careerSummary(ab).xp);
    // la partita già registrata altrove non si registra di nuovo qui
    expect(recordCareerGame(ab, input(finished(5), { boardId: 'alpi' })).gain.counted).toBe(false);
  });

  it('lettura prudente dei dati salvati', () => {
    expect(parseCareer(undefined)).toBeUndefined();
    const c = parseCareer({ sources: { x: { xp: -5, maps: { lago: { games: '3' } } } }, weekly: { week: 'rotto' }, rewards: ['a', 'a', 3] })!;
    expect(c.sources.x.xp).toBe(0);
    expect(c.sources.x.maps.lago.games).toBe(3);
    expect(c.weekly).toBeUndefined();
    expect(c.rewards).toEqual(['a']);
  });
});

describe('profilo con la carriera', () => {
  it('updateProfile registra la carriera una volta sola', () => {
    const s = finished();
    const base = { state: s, ctx, seat: 0, stats: s.stats[0], online: false };
    const now = new Date('2026-12-12T12:00:00Z');
    const p1 = updateProfile(emptyProfile(), base, 'classica', 'lago', now, { offsetMinutes: 60 });
    expect(careerSummary(p1.career).xp).toBeGreaterThan(0);
    const p2 = updateProfile(p1, base, 'classica', 'lago', now, { offsetMinutes: 60 });
    expect(careerSummary(p2.career).xp).toBe(careerSummary(p1.career).xp);
    // i vecchi contatori restano quelli di sempre
    expect(p2.games).toBe(2);
    // replay: niente carriera
    expect(updateProfile(emptyProfile(), base, 'classica', 'lago', now, { replay: true }).career).toBeUndefined();
  });

  it('esportare e importare tiene la carriera; i profili vecchi si leggono ancora', () => {
    const s = finished();
    const profile = updateProfile(emptyProfile(), { state: s, ctx, seat: 0, stats: s.stats[0], online: false }, 'classica', 'lago', new Date('2026-12-12T12:00:00Z'), { offsetMinutes: 60 });
    const mine: Progress = { profile, unlocked: [], title: '' };
    const back = parseProfileFile(JSON.stringify(profileFile(mine)), parseProgress)!;
    expect(back.profile.career).toEqual(profile.career);
    // stesso profilo reimportato: niente XP in più
    const merged = mergeProgress(back, mine);
    expect(careerSummary(merged.profile.career).xp).toBe(careerSummary(profile.career).xp);
    // profilo di prima della carriera (anche da un file .sdrogo-profilo)
    const old = JSON.stringify({ kind: 'sdrogopoli-profilo', version: 1, progress: { profile: { games: 3, wins: 1 }, unlocked: ['prima-partita'], title: '' } });
    const read = parseProfileFile(old, parseProgress)!;
    expect(read.profile.games).toBe(3);
    expect(read.profile.career).toBeUndefined();
    expect(mergeProgress(emptyProgress(), read)).toEqual(read);
  });
});
