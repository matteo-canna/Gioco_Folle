// Nomi delle caselle sul telefono: trattini morbidi tra le sillabe, mai a metà di una sillaba.
import { afterEach, describe, expect, it } from 'vitest';
import { setLang } from '../src/i18n';
import { softHyphens, tileCaption } from '../src/i18n/tileCaption';
import { BOARDS, board, setBoard } from '../src/data';

const shown = (s: string) => s.replace(/­/g, '-');

describe('trattini morbidi nei nomi delle caselle', () => {
  afterEach(() => { setLang('it'); setBoard('citta'); });

  it('divide le parole italiane in sillabe', () => {
    expect(['Camelie', 'Cantiere', 'Castello', 'Montagna', 'Approdo', 'Pescatori', 'Seggiovia'].map((w) => shown(softHyphens(w))))
      .toEqual(['Ca-me-lie', 'Can-tie-re', 'Ca-stel-lo', 'Mon-ta-gna', 'Ap-pro-do', 'Pe-sca-to-ri', 'Seg-gio-via']);
  });

  it('lascia intere le parole corte e il testo senza lettere', () => {
    expect(softHyphens('Vela')).toBe('Vela');
    expect(softHyphens('Piazza')).toBe('Piazza');
    expect(softHyphens('Lido 2')).toBe('Lido 2');
    expect(softHyphens('Caffè')).toBe('Caffè');
  });

  it('non cambia il testo in nessuna delle tre lingue: tolti i trattini il nome resta identico, con almeno due lettere per parte', () => {
    for (const lang of ['it', 'en', 'es'] as const) {
      setLang(lang);
      for (const b of BOARDS) {
        setBoard(b.id);
        for (const space of board.spaces) {
          const name = tileCaption(space.id);
          const out = softHyphens(name, space.type === 'property');
          expect(out.replace(/­/g, '')).toBe(name);
          for (const word of out.split(/[^\p{L}­]+/u)) {
            if (!word.includes('­')) continue;
            for (const piece of word.split('­')) expect(piece.length).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });

  it('in inglese divide bene le parole lunghe delle caselle (non solo quelle italiane)', () => {
    setLang('en');
    expect(shown(softHyphens('Surprises'))).toBe('Sur-pris-es');
    expect(shown(softHyphens('Surprise'))).toBe('Sur-prise');
    expect(shown(softHyphens('Lingotto Station'))).toBe('Lin-got-to Sta-tion');
    expect(shown(softHyphens('Disabled Parking Fine'))).toBe('Dis-abled Park-ing Fine');
    expect(shown(softHyphens('Lakeside'))).toBe('Lake-side');
    // un tabellone dell'editor può avere una casella con un nome qualsiasi
    expect(softHyphens('Constructor').replace(/\u00AD/g, '')).toBe('Constructor');
    expect(shown(softHyphens('Parco Valentino', true))).toBe('Parco Va-len-ti-no');
  });
});
