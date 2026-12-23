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

  it('non cambia il testo: tolti i trattini il nome resta lo stesso, con almeno due lettere per parte', () => {
    for (const b of BOARDS) {
      setBoard(b.id);
      for (const space of board.spaces) {
        const name = tileCaption(space.id);
        const out = softHyphens(name);
        expect(out.replace(/­/g, '')).toBe(name);
        for (const word of out.split(/[^\p{L}­]+/u)) for (const piece of word.split('­')) if (word.includes('­')) expect(piece.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("in inglese lascia fare al browser", () => {
    setLang('en');
    expect(softHyphens('Lakeside')).toBe('Lakeside');
    expect(shown(softHyphens('Parco Valentino', true))).toBe('Parco Va-len-ti-no');
  });
});
