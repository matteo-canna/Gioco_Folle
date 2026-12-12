// "Il tuo stile di gioco" (src/progression/playStyle.ts e src/ui/styleCard.ts).
import { describe, expect, it } from 'vitest';
import { emptyStats, type PlayerStats } from '../src/engine';
import { mergeStyle, parseStyle, playStyle, recordStyle, STYLE_MIN_GAMES, type StyleTotals } from '../src/progression/playStyle';
import { styleCard } from '../src/ui/styleCard';
import { setLang } from '../src/i18n';

function games(n: number, s: Partial<PlayerStats>, cash = 300, worth = 2000): StyleTotals | undefined {
  let t: StyleTotals | undefined;
  for (let i = 0; i < n; i++) t = recordStyle(t, { ...emptyStats(), ...s }, cash, worth);
  return t;
}

describe('stile di gioco', () => {
  it('serve qualche partita prima di dare un giudizio', () => {
    expect(playStyle(undefined)).toMatchObject({ style: null, games: 0, missing: STYLE_MIN_GAMES });
    expect(playStyle(games(2, { bought: 7, built: 12 }))).toMatchObject({ style: null, missing: 1 });
  });

  it('riconosce i cinque caratteri', () => {
    expect(playStyle(games(3, { bought: 7, built: 12, trades: 2 })).style).toBe('equilibrato');
    expect(playStyle(games(3, { bought: 7, built: 25, trades: 2 })).style).toBe('costruttore');
    expect(playStyle(games(3, { bought: 14, built: 12, trades: 2 })).style).toBe('collezionista');
    expect(playStyle(games(3, { bought: 7, built: 12, trades: 5 })).style).toBe('mercante');
    expect(playStyle(games(3, { bought: 3, built: 4, trades: 1 })).style).toBe('prudente');
  });

  it('le medie sono per partita', () => {
    const p = playStyle(games(4, { bought: 6, built: 10, trades: 1, rentReceived: 400, rentPaid: 300 }));
    expect(p.perGame).toEqual({ bought: 6, built: 10, trades: 1, rentReceived: 400, rentPaid: 300 });
  });

  it('si unisce tra dispositivi sommando e si legge scartando i valori strani', () => {
    const a = games(2, { bought: 5 })!;
    const b = games(1, { bought: 9 })!;
    expect(mergeStyle(a, b)).toMatchObject({ games: 3, bought: 19 });
    expect(mergeStyle(undefined, b)).toEqual(b);
    expect(parseStyle({ games: '3', bought: -4, built: 'x' })).toMatchObject({ games: 3, bought: 0, built: 0 });
    expect(parseStyle(null)).toBeUndefined();
    expect(parseStyle({ games: 0 })).toBeUndefined();
  });

  it('la scheda dice quante partite mancano, poi lo stile', () => {
    setLang('it');
    expect(styleCard(undefined, undefined, 'Ƒ')).toContain('Finisci 3 partite');
    const html = styleCard(games(3, { bought: 7, built: 25 }), undefined, 'Ƒ');
    expect(html).toContain('Costruttore');
    expect(html).toContain('Case costruite a partita: 25');
  });
});
