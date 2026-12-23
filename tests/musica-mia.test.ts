// "La mia musica": il gioco tace, non ferma le altre app e apre solo link sicuri.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanMusicLink } from '../src/ui/ownMusic';
import { engine } from './fakeAudio';

describe('la mia musica', () => {
  const session = { type: 'auto' };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { audioSession: session });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('spegne musica e paesaggio, lascia gli effetti e si mescola alle altre app', async () => {
    const { e, ctx } = engine();
    expect(session.type).toBe('playback');
    e.setScene('lago');
    e.unlock();
    await e.ready();
    expect(e.musicPlaying).toBe(true);
    e.setOwnMusic(true);
    expect(e.musicOn).toBe(false);
    expect(e.musicPlaying).toBe(false);
    expect(session.type).toBe('ambient');
    // un nuovo tocco non fa ripartire la musica del gioco
    e.unlock();
    expect(e.musicPlaying).toBe(false);
    const before = ctx.created;
    e.play('coin');
    expect(ctx.created).toBeGreaterThan(before);
  });

  it('tornare alla musica del gioco, dalle impostazioni o dal pulsante, la riaccende', async () => {
    for (const back of ['settings', 'button']) {
      const { e } = engine();
      e.unlock();
      await e.ready();
      e.setOwnMusic(true);
      if (back === 'settings') e.setOwnMusic(false);
      else e.setMusic(true);
      expect(e.ownMusic).toBe(false);
      expect(e.musicPlaying).toBe(true);
      expect(session.type).toBe('playback');
      e.setMusic(false);
    }
  });

  it('accetta solo link https senza credenziali', () => {
    expect(cleanMusicLink(' https://open.spotify.com/playlist/abc?si=1 ')).toBe('https://open.spotify.com/playlist/abc?si=1');
    for (const bad of ['', 'spotify', 'http://example.com/', 'javascript:alert(1)', 'data:text/html,x', 'https://a:b@example.com/']) expect(cleanMusicLink(bad)).toBeNull();
  });
});
