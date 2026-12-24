// Prove dei salvataggi a prova di guasto (B3):
// memoria piena, file rovinato, due schede aperte sulla stessa partita,
// scrittura interrotta a metà e salvataggi creati da una versione più nuova.
import { describe, expect, it, vi } from 'vitest';
import { createGame, openRound, SAVE_VERSION, type GameContext } from '../src/engine';
import { board, cards } from '../src/data';
import { GameSession } from '../src/ui/session';
import { inspectSaveText, parseSaveText } from '../src/ui/slots';
import { KEYS } from '../src/ui/prefs';
import { backupKey, type StorageLike } from '../src/progression/safeStore';
import { localRecord, readResume, RESUME_KEY, ResumeWriter } from '../src/progression/resume';
import { SaveTabGuard, type StorageEventLike, type StorageEventTargetLike } from '../src/progression/tabGuard';

class FakeStore implements StorageLike {
  data = new Map<string, string>();
  quotaFull = false;
  truncateKey: string | null = null;

  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    if (this.quotaFull) {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    }
    if (this.truncateKey === key) {
      this.data.set(key, value.slice(0, Math.max(1, Math.floor(value.length / 2))));
      return;
    }
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function makeCtx(): GameContext {
  return { board, cards };
}

function startMatch(ctx: GameContext, seed = 42) {
  return openRound(
    createGame(
      [
        { name: 'Ada', isBot: false },
        { name: 'Beppe', isBot: false },
      ],
      ctx,
      {},
      seed,
    ),
    ctx,
  );
}

describe('salvataggi a prova di guasto (B3)', () => {
  it('memoria del browser piena: segnala quota e lascia intatto il salvataggio precedente', () => {
    const ctx = makeCtx();
    const store = new FakeStore();
    const s = new GameSession(ctx, store);
    s.start(startMatch(ctx, 101));
    expect(s.save({ force: true })).toBe('ok');
    const savedBefore = store.getItem(KEYS.save);

    // Una mossa e poi la memoria si riempie
    s.apply({ type: 'roll' });
    store.quotaFull = true;
    expect(s.save()).toBe('quota');
    expect(s.lastSaveCode).toBe('quota');
    expect(store.getItem(KEYS.save)).toBe(savedBefore);

    // Anche ResumeWriter avvisa senza perdere la copia precedente
    store.quotaFull = false;
    const codes: string[] = [];
    const writer = new ResumeWriter(store, { minGapMs: 0, onWrite: (r) => codes.push(r.code) });
    writer.push(localRecord('local', 'lago', s.initial!, s.actions, s.state!, 1000));
    const prevResume = store.getItem(RESUME_KEY);
    store.quotaFull = true;
    writer.push(localRecord('local', 'lago', s.initial!, s.actions, s.state!, 2000));
    expect(codes).toEqual(['ok', 'quota']);
    expect(store.getItem(RESUME_KEY)).toBe(prevResume);
  });

  it('salvataggio principale rovinato (JSON rotto o struttura vuota): recupera dalla copia ~prec', () => {
    const ctx = makeCtx();
    const store = new FakeStore();
    const s1 = new GameSession(ctx, store);
    s1.start(startMatch(ctx, 202));
    expect(s1.save({ force: true })).toBe('ok');
    s1.apply({ type: 'roll' });
    expect(s1.save()).toBe('ok');
    const backup = store.getItem(backupKey(KEYS.save));
    expect(backup).toBeTruthy();

    // Caso 1: JSON troncato/invalido nella chiave principale
    store.data.set(KEYS.save, '{"version":2,"state":');
    const s2 = new GameSession(ctx, store);
    expect(s2.load()).toBe('recovered');
    expect(s2.lastLoadCode).toBe('recovered');
    expect(s2.state?.players.map((p) => p.name)).toEqual(['Ada', 'Beppe']);

    // Caso 2: JSON sintatticamente valido ma struttura SaveFile rovinata ({})
    store.data.set(KEYS.save, '{}');
    const s3 = new GameSession(ctx, store);
    expect(s3.load()).toBe('recovered');
    expect(s3.state?.players.map((p) => p.name)).toEqual(['Ada', 'Beppe']);

    // Caso 3: entrambe le copie rovinate → nessun crash, riparte pulito
    store.data.set(KEYS.save, '{}');
    store.data.set(backupKey(KEYS.save), 'rotto');
    const s4 = new GameSession(ctx, store);
    expect(s4.load()).toBe('invalid');
    expect(s4.state).toBeNull();
  });

  it('due schede aperte sulla stessa partita: non sovrascrive di nascosto e avvisa del conflitto', () => {
    const ctxA = makeCtx();
    const ctxB = makeCtx();
    const store = new FakeStore();

    // Scheda A avvia la partita
    const tabA = new GameSession(ctxA, store);
    tabA.start(startMatch(ctxA, 303));
    expect(tabA.save({ force: true })).toBe('ok');

    // Scheda B apre la stessa partita
    const tabB = new GameSession(ctxB, store);
    expect(tabB.load()).toBe('ok');

    // Scheda B fa una mossa e salva
    tabB.apply({ type: 'roll' });
    expect(tabB.save()).toBe('ok');
    const newerJson = store.getItem(KEYS.save);
    const newerMoves = tabB.actions.length;

    // Scheda A prova a fare una mossa vecchia e salvare: deve rilevare il conflitto e non sovrascrivere
    tabA.apply({ type: 'roll' });
    expect(tabA.save()).toBe('conflict');
    expect(tabA.lastSaveCode).toBe('conflict');
    expect(store.getItem(KEYS.save)).toBe(newerJson);

    // Ricaricando la scheda A si riallinea alla partita più recente
    expect(tabA.load()).toBe('ok');
    expect(tabA.actions.length).toBe(newerMoves);

    // Verifica anche la notifica immediata via evento storage tra schede
    const listeners = new Set<(e: StorageEventLike) => void>();
    const fakeWin: StorageEventTargetLike = {
      addEventListener: (_t, fn) => listeners.add(fn),
      removeEventListener: (_t, fn) => listeners.delete(fn),
    };
    const guard = new SaveTabGuard(KEYS.save);
    guard.remember(newerJson);
    const onConflict = vi.fn();
    const detach = guard.attachStorageListener(fakeWin, onConflict);
    for (const fn of listeners) fn({ key: KEYS.save, newValue: '{"altro":1}' });
    expect(onConflict).toHaveBeenCalledTimes(1);
    expect(guard.conflicted).toBe(true);
    detach();
  });

  it('scrittura interrotta a metà: rileva il troncamento e rimette a posto la copia precedente', () => {
    const ctx = makeCtx();
    const store = new FakeStore();
    const s = new GameSession(ctx, store);
    s.start(startMatch(ctx, 404));
    expect(s.save({ force: true })).toBe('ok');
    const goodBefore = store.getItem(KEYS.save);

    s.apply({ type: 'roll' });
    store.truncateKey = KEYS.save;
    expect(s.save()).toBe('invalid');
    // La copia buona viene subito ripristinata (o resta recuperabile da ~prec)
    store.truncateKey = null;
    expect(store.getItem(backupKey(KEYS.save))).toBe(goodBefore);

    const reload = new GameSession(ctx, store);
    expect(['ok', 'recovered']).toContain(reload.load());
    expect(reload.state?.players.map((p) => p.name)).toEqual(['Ada', 'Beppe']);

    // Anche su ResumeWriter la scrittura troncata non fa perdere la copia precedente
    const writer = new ResumeWriter(store, { minGapMs: 0 });
    writer.push(localRecord('local', 'lago', s.initial!, [], s.initial!, 1000));
    store.truncateKey = RESUME_KEY;
    writer.push(localRecord('local', 'lago', s.initial!, s.actions, s.state!, 2000));
    expect(writer.last?.code).toBe('invalid');
    store.truncateKey = null;
    const loadedResume = readResume(store, ctx);
    expect(['ok', 'recovered']).toContain(loadedResume.code);
    expect(loadedResume.data?.state.players.map((p) => p.name)).toEqual(['Ada', 'Beppe']);
  });

  it('salvataggio di una versione futura: non si carica, non si sovrascrive e in import dice chiaramente il motivo', () => {
    const ctx = makeCtx();
    const store = new FakeStore();
    const futureJson = JSON.stringify({ version: SAVE_VERSION + 5, state: { players: [], phase: 'roll' }, initial: { players: [], phase: 'roll' }, actions: [] });
    store.data.set(KEYS.save, futureJson);

    const s = new GameSession(ctx, store);
    expect(s.load()).toBe('future');
    expect(s.lastLoadCode).toBe('future');
    expect(s.state).toBeNull();

    // Anche provando a salvare una partita nuova non sovrascrive un dato di versione futura
    s.start(startMatch(ctx, 505));
    expect(s.save({ force: true })).toBe('future');
    expect(store.getItem(KEYS.save)).toBe(futureJson);

    // Importazione di un file .folle futuro vs rovinato
    const resFuture = inspectSaveText(futureJson, ctx, 1);
    expect(resFuture).toEqual({ ok: false, code: 'future' });
    expect(parseSaveText(futureJson, ctx, 1)).toBeNull();

    const resBad = inspectSaveText('{rotto', ctx, 1);
    expect(resBad).toEqual({ ok: false, code: 'invalid' });
  });
});
