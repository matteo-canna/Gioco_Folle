// Prove della musica multi-sezione per mappa e delle 20 firme sonore delle pedine (C3).
import { describe, expect, it, vi } from 'vitest';
import { SCENE_SCORES, scoreFor } from '../src/ui/audioScenes';
import { CHARACTER_RECIPES, CHARACTER_SOUND_IDS, MAX_CHARACTER_SOUND_DUR, characterSoundDuration, characterSoundScale, playCharacterSound } from '../src/ui/characterSounds';
import { CHARACTERS } from '../src/ui/characters';
import { cuePeak, TARGET_PEAK } from '../src/ui/uiSounds';
import { engine } from './fakeAudio';

describe('musica varia per mappa (C3)', () => {
  it('Lago, Alpi (montagna) e Venti (isola) hanno melodie distinte con almeno 3 sezioni ciascuna', () => {
    const keys = ['lago', 'montagna', 'isola'] as const;
    const fingerprints = new Set<string>();
    for (const k of keys) {
      const score = SCENE_SCORES[k];
      expect(score.sections.length, k).toBeGreaterThanOrEqual(3);
      expect(new Set(score.order).size, k).toBeGreaterThanOrEqual(3);
      for (const sec of score.sections) {
        expect(sec.chords.length).toBeGreaterThanOrEqual(4);
        expect(sec.arp.length).toBe(8);
        expect(sec.melody.length).toBe(16);
      }
      fingerprints.add(JSON.stringify(score.sections.map((s) => s.melody)));
    }
    expect(fingerprints.size).toBe(3);
    expect(scoreFor('lago')).toBe(SCENE_SCORES.lago);
    expect(scoreFor('alpi')).toBe(SCENE_SCORES.montagna);
    expect(scoreFor('venti')).toBe(SCENE_SCORES.isola);
  });

  it('la melodia tace quando una sezione torna nello stesso giro, e suona nelle altre', async () => {
    vi.useFakeTimers();
    try {
      const { e, ctx } = engine();
      e.setScene('lago');
      e.unlock();
      await e.ready();
      const inner = e as unknown as { tone: (...a: unknown[]) => void; beat: number };
      const played = [0, 0, 0, 0]; // note di melodia (volume 0,1) in ognuna delle 4 sezioni del giro
      const tone = inner.tone.bind(e);
      inner.tone = (...a: unknown[]) => {
        if (a[4] === 0.1) played[Math.floor(inner.beat / 32) % 4]++;
        tone(...a);
      };
      while (inner.beat < 128) {
        ctx.currentTime += 0.2;
        vi.advanceTimersByTime(200);
      }
      // Lago: approdo, pontile, approdo (riposo), riflessi
      expect(played[0]).toBeGreaterThan(0);
      expect(played[1]).toBeGreaterThan(0);
      expect(played[2]).toBe(0);
      expect(played[3]).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rispetta volumi, silenzio, musica personale e sospensione a pagina nascosta', async () => {
    vi.useFakeTimers();
    try {
      const { e, ctx } = engine();
      e.setScene('alpi');
      e.unlock();
      await e.ready();
      expect(e.musicPlaying).toBe(true);

      // avanza su più battute verificando che suoni senza errori
      const before = ctx.created;
      for (let i = 0; i < 40; i++) {
        ctx.currentTime += 0.2;
        vi.advanceTimersByTime(200);
      }
      expect(ctx.created).toBeGreaterThan(before);

      // pagina nascosta: sospende il contesto
      e.pageHidden();
      expect(e.suspendedInBackground).toBe(true);
      e.pageVisible();
      expect(e.suspendedInBackground).toBe(false);

      // musica personale spegne la musica del gioco
      e.setOwnMusic(true);
      expect(e.musicPlaying).toBe(false);
      e.setOwnMusic(false);
      expect(e.musicPlaying).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('firme sonore delle 20 pedine (C3)', () => {
  it('copre tutte e 20 le pedine con ricette distinte, sotto 0,6 s ed entro TARGET_PEAK', () => {
    const expectedIds = CHARACTERS.map((c) => c.id).sort();
    expect([...CHARACTER_SOUND_IDS].sort()).toEqual(expectedIds);
    expect(CHARACTER_SOUND_IDS).toHaveLength(20);

    const prints = new Set<string>();
    for (const id of CHARACTER_SOUND_IDS) {
      const recipe = CHARACTER_RECIPES[id];
      expect(recipe.layers.length, id).toBeGreaterThan(0);
      const dur = characterSoundDuration(id);
      expect(dur, `${id} dur=${dur}`).toBeLessThan(MAX_CHARACTER_SOUND_DUR);
      const scale = characterSoundScale(id);
      const scaled = { ...recipe, layers: recipe.layers.map((l) => ({ ...l, gain: l.gain * scale })) };
      expect(cuePeak(scaled), id).toBeLessThanOrEqual(TARGET_PEAK + 1e-9);
      prints.add(JSON.stringify(recipe.layers));
    }
    expect(prints.size).toBe(20);
  });

  it('playCharacterSound rispetta sfxOn, sblocco e rifiuta id sconosciuti', async () => {
    const { e, ctx } = engine();
    expect(playCharacterSound('mago', undefined, e)).toBe(false);
    e.unlock();
    await e.ready();

    const before = ctx.created;
    expect(playCharacterSound('mago', undefined, e)).toBe(true);
    expect(ctx.created).toBeGreaterThan(before);

    expect(playCharacterSound('inesistente', undefined, e)).toBe(false);

    e.setSfx(false);
    const mutedBefore = ctx.created;
    expect(playCharacterSound('banchiere', undefined, e)).toBe(false);
    expect(ctx.created).toBe(mutedBefore);
  });
});
