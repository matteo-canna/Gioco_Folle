// "Cosa è successo": le azioni uguali di seguito diventano una riga sola.
import { describe, expect, it } from 'vitest';
import { compactNews } from '../src/ui/logText';
import { setLang, text } from '../src/i18n';

const b = (name: string, space: string) => ({ k: 'log.builds' as const, p: { name, space } });

describe('notizie raggruppate', () => {
  it('sette case dello stesso giocatore diventano una riga con le vie', () => {
    const out = compactNews(
      [{ k: 'log.rolls', p: { name: 'Bruno', a: 1, b: 2 } }, b('Bruno', 'mercato-1'), b('Bruno', 'mercato-2'), b('Bruno', 'mercato-1'), b('Anna', 'borgo-1'), { k: 'log.turn', p: { name: 'Anna' } }],
      (id) => id.toUpperCase(),
    );
    expect(out).toHaveLength(4);
    expect(out[1]).toEqual({ k: 'log.buildsMany', p: { name: 'Bruno', n: 3, list: 'MERCATO-1 (2), MERCATO-2' } });
    // una sola casa resta com'era
    expect(out[2]).toEqual(b('Anna', 'borgo-1'));
    setLang('it');
    expect(text(out[1] as never)).toBe('Bruno costruisce 3 case: MERCATO-1 (2), MERCATO-2.');
  });

  it('le righe di testo e le altre voci non cambiano', () => {
    const lines = ['vecchia riga', { k: 'log.turn' as const, p: { name: 'Anna' } }];
    expect(compactNews(lines, (id) => id)).toEqual(lines);
  });
});
