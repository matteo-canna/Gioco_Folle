// Interfaccia: quando compare la guida del primo avvio e quanto pesano gli avvisi in fila.
import { describe, expect, it } from 'vitest';
import { isFirstLaunch } from '../src/ui/welcome';
import { noticeWeight } from '../src/ui/moments';

const fakeStorage = (keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null });

describe('primo avvio guidato', () => {
  it('compare solo se nel browser non c’è ancora niente del gioco', () => {
    expect(isFirstLaunch(fakeStorage([]))).toBe(true);
    expect(isFirstLaunch(fakeStorage(['altro-sito']))).toBe(true);
    expect(isFirstLaunch(fakeStorage(['sdrogopoli-impostazioni']))).toBe(false);
    expect(isFirstLaunch(fakeStorage(['x', 'sdrogopoli-partita']))).toBe(false);
  });
  it('senza memoria del browser non disturba', () => {
    expect(isFirstLaunch(null)).toBe(false);
  });
});

describe('avvisi in fila', () => {
  it('le carte e il cronista sono grandi, i soldi piccoli, il resto normale', () => {
    expect(noticeWeight({ k: 'log.draws' } as never)).toBe('big');
    expect(noticeWeight({ k: 'cron.lead' } as never)).toBe('big');
    expect(noticeWeight({ k: 'log.rent' } as never)).toBe('small');
    expect(noticeWeight({ k: 'log.jail' } as never)).toBe('normal');
  });
});
