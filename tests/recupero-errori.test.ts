import { describe, expect, it } from 'vitest';
import {
  formatCrashSummary,
  isBenignError,
  LOOP_WINDOW_MS,
  MAX_RECOVERIES_IN_WINDOW,
  RecoveryLoopGuard,
} from '../src/ui/crashRecovery';
import { reportUrl } from '../src/ui/report';
import type { StorageLike } from '../src/progression/safeStore';

function memStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe('B2 · recupero dagli errori imprevisti', () => {
  it('distingue gli errori innocui da quelli gravi', () => {
    expect(isBenignError(new Error('ResizeObserver loop completed with undelivered notifications.'))).toBe(true);
    expect(isBenignError(Object.assign(new Error('aborted'), { name: 'AbortError' }))).toBe(true);
    expect(isBenignError(Object.assign(new Error('superseded'), { name: 'EngineError', code: 'superseded' }))).toBe(true);
    expect(isBenignError(Object.assign(new Error('regola'), { name: 'RuleError' }))).toBe(true);
    expect(isBenignError(null, 'Script error.')).toBe(true);
    // rete assente, collegamento tra dispositivi caduto, estensioni del browser: la partita va avanti
    expect(isBenignError(new TypeError('Failed to fetch dynamically imported module: x.js'))).toBe(true);
    expect(isBenignError(new TypeError('Load failed'))).toBe(true);
    expect(isBenignError(Object.assign(new Error('ICE'), { name: 'OperationError' }))).toBe(true);
    expect(isBenignError(Object.assign(new Error('x'), { stack: 'Error: x\n at chrome-extension://abc/c.js:1' }))).toBe(true);
    expect(isBenignError(new TypeError('Cannot read properties of undefined'))).toBe(false);
    expect(isBenignError('Errore imprevisto nel turno')).toBe(false);
  });

  it('formatta e tronca il riepilogo tecnico in modo sicuro', () => {
    expect(formatCrashSummary(new Error('Crash\n   imprevisto'))).toBe('Error: Crash imprevisto');
    const longMsg = 'x'.repeat(400);
    expect(formatCrashSummary(longMsg).length).toBeLessThanOrEqual(240);
  });

  it('evita cicli di ricaricamento entro la finestra temporale', () => {
    let now = 1_000_000;
    const guard = new RecoveryLoopGuard(memStorage(), () => now);
    expect(guard.isLooping()).toBe(false);
    for (let i = 0; i < MAX_RECOVERIES_IN_WINDOW; i++) {
      expect(guard.record()).toBe(false);
      now += 1000;
    }
    expect(guard.isLooping()).toBe(true);
    expect(guard.record()).toBe(true);
    // dopo la finestra di sicurezza il contatore scade e il recupero torna disponibile
    now += LOOP_WINDOW_MS + 1000;
    expect(guard.isLooping()).toBe(false);
    guard.reset();
    expect(guard.isLooping()).toBe(false);
  });

  it('allega l\'errore al link di segnalazione manuale (senza invio automatico)', () => {
    const prevWin = globalThis.window;
    const prevNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'window', { value: { innerWidth: 1280, innerHeight: 800 }, configurable: true });
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'TestBrowser/1.0' }, configurable: true });
    try {
      const url = reportUrl(null, '2d', 'TestBrowser/1.0', 'TypeError: boom');
      expect(url).toContain('https://github.com/matteo-canna/Gioco_Folle/issues/new?');
      expect(new URL(url).searchParams.get('body')).toContain('TypeError: boom');
    } finally {
      Object.defineProperty(globalThis, 'window', { value: prevWin, configurable: true });
      Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    }
  });
});
