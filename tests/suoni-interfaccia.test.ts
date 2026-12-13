// Ciclo 3 (L5): suoni dell'interfaccia e delle battute. Volume uniforme, ogni battuta che conta ha
// un suono, filtro contro le raffiche a velocità alta e nei replay, silenzio prima del tocco o con
// gli effetti spenti, limite di voci rispettato.
import { describe, expect, it } from 'vitest';
import { CUE_RECIPES, CueGate, cueDuration, cueForBeat, cuePeak, cueScale, TARGET_PEAK, UI_CUES } from '../src/ui/uiSounds';
import { BEAT_TYPES, type Beat, type BeatType } from '../src/contracts/cycle3';
import { engine } from './fakeAudio';
import { MAX_VOICES } from '../src/ui/audioMix';

const beat = (type: BeatType, extra: Partial<Beat> = {}): Beat => ({ id: 'x', type, weight: 'normal', players: [0], spaces: [], ms: 0, ...extra }) as Beat;

describe('ricette', () => {
  it('ogni suono ha una ricetta corta e non vuota', () => {
    for (const c of UI_CUES) {
      expect(CUE_RECIPES[c].layers.length).toBeGreaterThan(0);
      expect(cueDuration(c)).toBeLessThan(1.2);
    }
  });

  it('dopo la normalizzazione tutti i suoni hanno lo stesso picco (i suoni di interfaccia più bassi)', () => {
    for (const c of UI_CUES) {
      const scaled = { ...CUE_RECIPES[c], layers: CUE_RECIPES[c].layers.map((l) => ({ ...l, gain: l.gain * cueScale(c) })) };
      const peak = cuePeak(scaled);
      expect(peak).toBeLessThanOrEqual(TARGET_PEAK + 1e-9);
      expect(peak).toBeGreaterThanOrEqual(TARGET_PEAK * 0.5 - 1e-9);
    }
    expect(cuePeak({ ...CUE_RECIPES.victory, layers: CUE_RECIPES.victory.layers.map((l) => ({ ...l, gain: l.gain * cueScale('victory') })) })).toBeCloseTo(TARGET_PEAK, 6);
  });
});

describe('battuta → suono', () => {
  it('ogni tipo di battuta ha una risposta definita e i momenti forti suonano', () => {
    for (const t of BEAT_TYPES) {
      const c = cueForBeat(beat(t));
      expect(c === null || UI_CUES.includes(c)).toBe(true);
    }
    expect(cueForBeat(beat('dice'))).toBe('diceRoll');
    expect(cueForBeat(beat('move'))).toBe('step');
    expect(cueForBeat(beat('move', { jump: true }))).toBeNull();
    expect(cueForBeat(beat('payment', { amount: 20 }))).toBe('coinSmall');
    expect(cueForBeat(beat('payment', { amount: 150 }))).toBe('coinMedium');
    expect(cueForBeat(beat('payment', { amount: 600 }))).toBe('coinLarge');
    expect(cueForBeat(beat('buy'))).toBe('stamp');
    expect(cueForBeat(beat('auctionEnd'))).toBe('gavel');
    expect(cueForBeat(beat('auctionEnd', { players: [] }))).toBeNull();
    expect(cueForBeat(beat('card'))).toBe('cardFlip');
    expect(cueForBeat(beat('jail', { jail: 'in' }))).toBe('jailSiren');
    expect(cueForBeat(beat('build'))).toBe('build');
    expect(cueForBeat(beat('bankrupt'))).toBe('bankrupt');
    expect(cueForBeat(beat('gameOver'))).toBe('victory');
    expect(cueForBeat(beat('turn'))).toBeNull();
  });
});

describe('filtro contro le raffiche', () => {
  it('a velocità normale passano anche le battute piccole, non lo stesso suono due volte di fila', () => {
    const g = CueGate.forPace(1);
    expect(g.allow('step', 'small', 0)).toBe(true);
    expect(g.allow('step', 'small', 0.01)).toBe(false);
    expect(g.allow('step', 'small', 0.1)).toBe(true);
  });

  it('veloce: niente battute piccole e al massimo 5 suoni al secondo', () => {
    const g = CueGate.forPace(2);
    expect(g.allow('step', 'small', 0)).toBe(false);
    let ok = 0;
    UI_CUES.filter((c) => c !== 'victory' && c !== 'bankrupt').forEach((c, i) => (ok += g.allow(c, 'normal', i * 0.01) ? 1 : 0));
    expect(ok).toBe(5);
  });

  it('replay e istantanea: solo i momenti forti, ma vittoria e fallimento sempre', () => {
    for (const g of [CueGate.forPace(1, true), CueGate.forPace(Infinity)]) {
      expect(g.allow('coinSmall', 'normal', 0)).toBe(false);
      expect(g.allow('coinLarge', 'big', 0)).toBe(true);
      expect(g.allow('coinLarge', 'big', 0.1)).toBe(false);
      expect(g.allow('victory', 'big', 0.1)).toBe(true);
      expect(g.allow('bankrupt', 'big', 0.11)).toBe(true);
    }
  });

  it('cento battute in un secondo a velocità veloce producono pochi suoni', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    e.setPace(2);
    let played = 0;
    for (let i = 0; i < 100; i++) {
      ctx.currentTime = i * 0.01;
      if (e.playBeat(beat(i % 2 ? 'payment' : 'move', { amount: 40, weight: i % 2 ? 'normal' : 'small' }))) played++;
    }
    expect(played).toBeGreaterThan(0);
    expect(played).toBeLessThanOrEqual(6);
  });
});

describe('motore audio', () => {
  it('nessun suono prima del primo tocco o con gli effetti spenti', async () => {
    const { e, ctx } = engine();
    expect(e.cue('tap')).toBe(false);
    e.unlock();
    await e.ready();
    const before = ctx.created;
    e.setSfx(false);
    expect(e.cue('tap')).toBe(false);
    expect(e.playBeat(beat('buy'))).toBeNull();
    expect(ctx.created).toBe(before);
    e.setSfx(true);
    expect(e.cue('tap')).toBe(true);
    expect(ctx.created).toBeGreaterThan(before);
  });

  it('suona le battute con il suono giusto e rispetta il limite di voci', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    expect(e.playBeat(beat('buy'))).toBe('stamp');
    ctx.currentTime = 1;
    expect(e.playBeat(beat('turn'))).toBeNull();
    // tanti suoni diversi nello stesso istante: il limite di voci tiene le voci sotto il massimo
    // (i suoni meno importanti cedono il posto a quelli nuovi più importanti)
    for (const c of UI_CUES) e.cue(c, undefined, 'big');
    expect(e.activeVoices).toBeLessThanOrEqual(MAX_VOICES);
  });

  it('con posizione il suono passa dalla panoramica stereo', async () => {
    const { e, ctx } = engine();
    e.unlock();
    await e.ready();
    const before = ctx.created;
    expect(e.cue('coinMedium', { x: 8, z: 3 })).toBe(true);
    expect(ctx.created).toBeGreaterThan(before);
  });
});
