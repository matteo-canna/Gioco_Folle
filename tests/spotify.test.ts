// Mini lettore di Spotify (app per Mac): link accettati e risposta dell'app.
import { expect, it } from 'vitest';
import { clock, readAnswer, spotifyUri } from '../src/ui/spotify';

it('riconosce i link copiati da Spotify e rifiuta gli altri', () => {
  expect(spotifyUri(' https://open.spotify.com/playlist/37i9dQZF1DX?si=abc ')).toBe('spotify:playlist:37i9dQZF1DX');
  expect(spotifyUri('https://open.spotify.com/intl-it/track/4uLU6h')).toBe('spotify:track:4uLU6h');
  expect(spotifyUri('spotify:album:1A2b')).toBe('spotify:album:1A2b');
  for (const bad of ['', 'ciao', 'https://open.spotify.com/', 'https://open.spotify.com.example.com/track/1', 'http://open.spotify.com/track/1', 'spotify:track:1" & quit'])
    expect(spotifyUri(bad)).toBeNull();
});

it('legge la canzone, gli stati di Spotify e le risposte rotte', () => {
  const raw = ['paused', 'Alba, sul lago', 'Ada', 'https://i.scdn.co/image/x', '185', '62', '70', '1', '0'];
  expect(readAnswer(raw.join('\u001f'))).toEqual({
    playing: false, title: 'Alba, sul lago', artist: 'Ada', cover: 'https://i.scdn.co/image/x', length: 185, position: 62, volume: 70, shuffle: true, repeat: false,
  });
  expect(readAnswer(raw.join('\u001f').replace('https', 'javascript'))).toMatchObject({ cover: '' });
  expect(['off', 'missing', 'denied', 'error', '', null, 'playing'].map(readAnswer)).toEqual(['off', 'missing', 'denied', 'error', 'error', 'error', 'error']);
  expect(clock(185)).toBe('3:05');
});
