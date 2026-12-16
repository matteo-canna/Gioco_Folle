import { describe, it, expect } from 'vitest';
import { baseVersion, composeVersion, gameVersion, mainlineCommits } from '../scripts/versione';

// Il numero di versione cresce da solo a ogni unione su main (scripts/versione.ts).
describe('numero di versione', () => {
  it('tiene maggiore e minore di package.json e usa il conteggio dei commit come ultimo numero', () => {
    expect(composeVersion('0.2.3', 131)).toBe('0.2.131');
    expect(composeVersion('1.4.0', 7)).toBe('1.4.7');
  });

  it('senza la storia di git resta la versione di package.json', () => {
    expect(composeVersion('0.2.3', null)).toBe('0.2.3');
    expect(composeVersion('0.2.3', 0)).toBe('0.2.3');
  });

  it('un commit in più dà una versione più alta', () => {
    const a = composeVersion('0.2.3', 119).split('.').map(Number);
    const b = composeVersion('0.2.3', 120).split('.').map(Number);
    expect(b[2]).toBeGreaterThan(a[2]);
  });

  it('nel repository la versione è valida per il Mac (tre numeri)', () => {
    const v = gameVersion();
    expect(v).toMatch(/^\d+\.\d+\.\d+$/);
    const commits = mainlineCommits();
    expect(v).toBe(commits === null ? baseVersion() : composeVersion(baseVersion(), commits));
  });
});
