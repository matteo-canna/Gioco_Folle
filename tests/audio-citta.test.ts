// Audio del ciclo 2: tre piani per città, ambiente, musica a stati sul battere, limite di voci,
// abbassamento sotto i suoni importanti, raffiche e pulizia dopo molti cambi di scena.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BurstGate, cityPlanes, daylight, duckFor, MAX_VOICES, mixFor, musicStateFor, nextBarTime, VoiceLimiter, CITY_PLANES } from '../src/ui/audioMix';
import { MOOD_STYLES, MOODS } from '../src/ui/audioScenes';
import type { CityId } from '../src/contracts/cycle2';
import { engine, finishSounds } from './fakeAudio';
import { newGame } from './helpers';

const CITIES: CityId[] = ['lago', 'alpi', 'venti'];
const gain = (city: CityId, plane: string, env = {}) => mixFor(city, env).find((m) => m.plane === plane)!;

describe('tre piani per città', () => {
  it('ogni città ha fondo, attività e primo piano con suoni propri', () => {
    expect(CITY_PLANES.lago).toEqual({ fondo: ['acqua'], attivita: ['approdi'], primoPiano: ['mercato'] });
    expect(CITY_PLANES.alpi).toEqual({ fondo: ['valle'], attivita: ['treno'], primoPiano: ['stazione'] });
    expect(CITY_PLANES.venti).toEqual({ fondo: ['onde'], attivita: ['darsena'], primoPiano: ['vele'] });
    for (const c of CITIES) {
      const p = cityPlanes(c);
      expect(p.attivita.layers.length).toBeGreaterThan(0);
      expect(p.primoPiano.layers.length).toBeGreaterThan(0);
    }
    expect(cityPlanes('alpi').attivita.layers).toContain('treno');
    expect(cityPlanes('venti').attivita.layers).toContain('darsena');
    expect(cityPlanes('lago').primoPiano.layers).toContain('mercato');
  });

  it('vento e pioggia alzano il fondo, la notte abbassa le attività, la distanza il primo piano', () => {
    for (const c of CITIES) {
      expect(gain(c, 'fondo', { wind: 1 }).gain).toBeGreaterThan(gain(c, 'fondo', { wind: 0 }).gain);
      expect(gain(c, 'fondo', { wind: 1 }).lowpass).toBeGreaterThan(gain(c, 'fondo', { wind: 0 }).lowpass);
      expect(gain(c, 'attivita', { dayPhase: 0 }).gain).toBeLessThan(gain(c, 'attivita', { dayPhase: 0.5 }).gain * 0.5);
      expect(gain(c, 'primoPiano', { distance: 40 }).gain).toBeLessThan(gain(c, 'primoPiano', { distance: 8 }).gain * 0.2);
      expect(gain(c, 'primoPiano', { distance: 40 }).lowpass).toBeLessThan(gain(c, 'primoPiano', { distance: 8 }).lowpass);
      expect(gain(c, 'primoPiano', { rain: 1 }).gain).toBeLessThan(gain(c, 'primoPiano', { rain: 0 }).gain);
      // la telecamera spostata a destra porta il primo piano a destra
      expect(gain(c, 'primoPiano', { x: 10, z: 2 }).pan).toBeGreaterThan(0.5);
      expect(gain(c, 'fondo', { x: 10, z: 2 }).pan).toBe(0);
    }
    expect(daylight(0)).toBe(0);
    expect(daylight(0.5)).toBe(1);
    // valori strani non rompono niente
    const odd = mixFor('lago', { wind: NaN, rain: 5, distance: -3 });
    for (const m of odd) expect(Number.isFinite(m.gain) && m.gain >= 0).toBe(true);
  });
});

describe('musica a stati', () => {
  it('esplorazione, progetto, asta, rischio, vittoria', () => {
    const s = newGame(['Anna', 'Bruno']);
    expect(musicStateFor(s)).toBe('esplorazione');
    expect(musicStateFor({ ...s, projects: { p: { progress: 80, completed: false } } })).toBe('progetto');
    expect(musicStateFor({ ...s, projects: { p: { progress: 0, completed: true } } })).toBe('esplorazione');
    expect(musicStateFor({ ...s, phase: 'auction' })).toBe('asta');
    expect(musicStateFor({ ...s, phase: 'gameOver' })).toBe('vittoria');
    expect(musicStateFor({ ...s, players: [{ money: -1, bankrupt: false }, { money: 500, bankrupt: false }] })).toBe('rischio');
    expect(musicStateFor({ ...s, me: 0, players: [{ money: 60, bankrupt: false }, { money: 500, bankrupt: false }] })).toBe('rischio');
    for (const m of MOODS) expect(MOOD_STYLES[m]).toBeTruthy();
  });

  it('il cambio aspetta la prossima battuta', () => {
    // 120 bpm, 4/4: una battuta ogni 2 secondi
    expect(nextBarTime(0.5, 0, 120)).toBe(2);
    expect(nextBarTime(2, 0, 120)).toBe(2);
    expect(nextBarTime(2.01, 0, 120)).toBe(4);
    expect(nextBarTime(-1, 0, 120)).toBe(0);
  });
});

describe('voci, abbassamento e raffiche', () => {
  it('al massimo MAX_VOICES voci: entra solo chi conta di più', () => {
    const v = new VoiceLimiter();
    for (let i = 0; i < MAX_VOICES; i++) expect(v.admit(0, 1, 3)).not.toBe(null);
    expect(v.admit(0, 1, 2)).toBe(null);
    expect(v.admit(0, 1, 9)).not.toBe(null);
    expect(v.active).toBe(MAX_VOICES);
    // finite le voci, c'è di nuovo posto
    expect(v.admit(2, 1, 1)).not.toBe(null);
    expect(v.active).toBe(1);
  });

  it('i suoni importanti abbassano la musica, gli altri no', () => {
    expect(duckFor('win')!.factor).toBeLessThan(duckFor('gavel')!.factor);
    expect(duckFor('click')).toBe(null);
  });

  it('a velocità alta e nel replay gli effetti a raffica si saltano', () => {
    const normal = BurstGate.forPace(1);
    let n = 0;
    for (let i = 0; i < 20; i++) if (normal.allow('coin', i * 0.05)) n++;
    expect(n).toBe(20);
    const fast = BurstGate.forPace(2);
    n = 0;
    for (let i = 0; i < 20; i++) if (fast.allow('coin', i * 0.05)) n++;
    expect(n).toBeLessThan(6);
    const replay = BurstGate.forPace(1, true);
    n = 0;
    for (let i = 0; i < 40; i++) if (replay.allow(['coin', 'pay', 'dice', 'hop'][i % 4], i * 0.05)) n++;
    expect(n).toBeLessThanOrEqual(6);
    // la vittoria passa sempre
    expect(replay.allow('win', 2)).toBe(true);
    expect(replay.allow('win', 2.01)).toBe(true);
  });
});

describe('motore audio', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("l'ambiente regola i piani del paesaggio della città", async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    e.setScene('alpi');
    const created = ctx.created;
    e.setEnvironment({ wind: 0.9, rain: 0.5, dayPhase: 0.1, distance: 35 });
    // regolare il mix non crea nodi nuovi
    expect(ctx.created).toBe(created);
    expect(e.environment.wind).toBe(0.9);
  });

  it('lo stato musicale cambia sul battere, non subito', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    expect(e.musicPlaying).toBe(true);
    e.setMusicState('asta');
    expect(e.musicState).toBe('asta');
    expect(e.currentMood).toBe('explore');
    for (let i = 0; i < 40 && e.currentMood === 'explore'; i++) {
      ctx.currentTime += 0.1;
      vi.advanceTimersByTime(100);
    }
    expect(e.currentMood).toBe('auction');
    // senza musica il cambio è immediato
    e.setMusic(false);
    e.setMusicState('vittoria');
    expect(e.currentMood).toBe('victory');
  });

  it('effetti oltre il limite di voci non creano nodi', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    e.setMusic(false);
    for (let i = 0; i < MAX_VOICES; i++) e.play('landmark');
    const before = ctx.created;
    e.play('click');
    expect(ctx.created).toBe(before);
    expect(e.activeVoices).toBe(MAX_VOICES);
  });

  it('a velocità veloce gli effetti ripetuti si saltano', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    e.setMusic(false);
    e.setPace(Infinity);
    const before = ctx.created;
    e.play('coin');
    const one = ctx.created - before;
    e.play('coin');
    expect(ctx.created - before).toBe(one);
  });

  it('dopo 20 cambi di scena e di stato non restano nodi né timer', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    const scenes = ['lago', 'alpi', 'venti', 'citta'];
    const states = ['esplorazione', 'progetto', 'asta', 'rischio', 'vittoria'] as const;
    for (let i = 0; i < 20; i++) {
      e.setScene(scenes[i % scenes.length]);
      e.setEnvironment({ wind: (i % 5) / 4, dayPhase: (i % 7) / 7, distance: 8 + i });
      e.setMusicState(states[i % states.length]);
      e.play('gavel', { x: i - 10, z: 5 });
      for (let k = 0; k < 20; k++) {
        ctx.currentTime += 0.25;
        vi.advanceTimersByTime(250);
        finishSounds(ctx);
      }
    }
    e.stopScene();
    e.setMusic(false);
    ctx.currentTime += 10;
    vi.advanceTimersByTime(10_000);
    finishSounds(ctx);
    expect(e.liveNodes).toBe(0);
    expect(e.musicPlaying).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
