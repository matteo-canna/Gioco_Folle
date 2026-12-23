// Brano personale dell'app per Mac: suona al posto della musica del gioco, e il repository non contiene brani.
import { execFileSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/ui/audio';
import { FakeContext } from './fakeAudio';

it('il brano scelto si accende e si spegne con la musica; tolto lui torna quella del gioco', async () => {
  const ctx = new FakeContext();
  const connect = vi.fn();
  Object.assign(ctx, { createMediaElementSource: vi.fn(() => ({ connect })) });
  const audio = new AudioEngine({ createContext: () => ctx as unknown as AudioContext });
  await audio.ready();
  const song = { paused: true, loop: false, play() { this.paused = false; return Promise.resolve(); }, pause() { this.paused = true; } };
  audio.setSong(song as unknown as HTMLAudioElement);
  audio.unlock();
  expect([song.paused, song.loop, audio.musicPlaying]).toEqual([false, true, true]);
  audio.setMusic(false);
  expect([song.paused, audio.musicPlaying]).toEqual([true, false]);
  audio.setMusic(true);
  expect(song.paused).toBe(false);
  expect(connect).toHaveBeenCalledTimes(1);
  audio.setSong(null);
  expect(song.paused).toBe(true);
  expect(audio.musicPlaying).toBe(true);
  audio.setMusic(false);
});

it('nessun brano nel repository', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' });
  expect(files.split('\n').filter((f) => /\.(mp3|m4a|ogg|wav|aac)$/i.test(f))).toEqual([]);
});
