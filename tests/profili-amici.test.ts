// Profili per ogni amico sullo stesso dispositivo (src/ui/prefs.ts).
import { beforeEach, describe, expect, it } from 'vitest';
import {
  emptyProgress,
  isOwner,
  loadFriends,
  loadProgress,
  loadProgressFor,
  MAX_FRIENDS,
  nameKey,
  ownerName,
  parseFriends,
  saveProgressFor,
  setOwnerName,
} from '../src/ui/prefs';

class MemoryStorage {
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

beforeEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage();
});

function withGames(n: number) {
  const p = emptyProgress();
  p.profile.games = n;
  return p;
}

describe('profili degli amici', () => {
  it('prima che ci sia un padrone, tutti usano il profilo di sempre', () => {
    expect(ownerName()).toBeNull();
    expect(isOwner('Chiunque')).toBe(true);
  });

  it('il padrone usa il profilo di sempre, gli amici il loro', () => {
    setOwnerName('Matteo');
    saveProgressFor('  matteo ', withGames(5));
    saveProgressFor('Giulia', withGames(2));
    expect(loadProgress().profile.games).toBe(5);
    expect(loadProgressFor('Matteo').profile.games).toBe(5);
    expect(loadProgressFor('giulia').profile.games).toBe(2);
    expect(loadProgressFor('Luca').profile.games).toBe(0);
    expect(Object.values(loadFriends()).map((f) => f.name)).toEqual(['Giulia']);
  });

  it('i nomi si confrontano senza maiuscole e spazi in più', () => {
    expect(nameKey('  Anna  Maria ')).toBe('anna maria');
  });

  it(`tiene al massimo ${MAX_FRIENDS} amici, i più recenti`, () => {
    setOwnerName('Matteo');
    for (let i = 0; i < MAX_FRIENDS + 3; i++) saveProgressFor(`Amico ${i}`, withGames(i), new Date(2026, 0, 1, 0, i));
    const names = Object.values(loadFriends()).map((f) => f.name);
    expect(names).toHaveLength(MAX_FRIENDS);
    expect(names).not.toContain('Amico 0');
    expect(names).toContain(`Amico ${MAX_FRIENDS + 2}`);
  });

  it('scarta i dati rovinati', () => {
    expect(parseFriends('non json')).toEqual({});
    expect(parseFriends('[1,2]')).toEqual({});
    expect(Object.keys(parseFriends('{"x":{"name":"Bea","progress":{"profile":{"games":"3"}}},"y":{"name":""}}'))).toEqual(['bea']);
  });
});
