// "a" davanti a un nome che comincia per A diventa "ad" (Tocca ad Ada), solo in italiano.
import { describe, expect, it } from 'vitest';
import { format } from '../src/i18n';

describe('a / ad davanti ai nomi', () => {
  it('usa "ad" davanti a un nome che comincia per A, anche dentro un tag', () => {
    expect(format('it', 'turn.of', { name: '<strong>Ada</strong>' })).toBe('Tocca ad <strong>Ada</strong>');
    expect(format('it', 'turn.of', { name: 'Alberto' })).toBe('Tocca ad Alberto');
  });
  it('lascia "a" davanti agli altri nomi e nelle altre lingue', () => {
    expect(format('it', 'turn.of', { name: 'Bruno' })).toBe('Tocca a Bruno');
    expect(format('en', 'turn.of', { name: 'Ada' })).not.toContain('ad Ada');
  });
});
