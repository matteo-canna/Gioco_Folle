// Account dei giocatori sullo stesso dispositivo (src/progression/accounts.ts e accountOps.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNTS_KEY, dataKey, finishSwitch, findByName, loadRegistry, MAX_ACCOUNTS, OWNER_KEY, readBundle, snapshot, writeAccountKey } from '../src/progression/accounts';
import { checkPin, createAccount, ensureAccounts, makePin, removeAccount, renameAccount, setAccountPin, switchAccount, validPin } from '../src/progression/accountOps';

class MemoryStorage {
  data = new Map<string, string>();
  failAfter = Infinity;
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.failAfter-- <= 0) throw new DOMException('pieno', 'QuotaExceededError');
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

let store: MemoryStorage;
const ids = ['aaaa1111', 'bbbb2222', 'cccc3333'];

beforeEach(() => {
  store = new MemoryStorage();
  // preferenze di chi usa già il dispositivo prima degli account
  store.setItem('sdrogopoli-profilo', '{"title":"vecchio"}');
  store.setItem('sdrogopoli-profilo~prec', '{"title":"prima"}');
  store.setItem('sdrogopoli-aspetto', '[{"character":"chef","color":"#27ae60"}]');
  store.setItem('sdrogopoli-impostazioni', '{"lang":"en"}');
  // cose del dispositivo, in comune
  store.setItem('sdrogopoli-partita', '{"partita":1}');
  store.setItem('sdrogopoli-tabelloni', '[]');
});

function start(owner?: string) {
  if (owner) store.setItem(OWNER_KEY, owner);
  return ensureAccounts(store, new Date('2026-12-16T10:00:00Z'), () => ids[0]).registry!;
}

describe('primo account', () => {
  it('nasce con i dati che ci sono già e il nome del proprietario', () => {
    const r = start('Matteo');
    expect(r.accounts).toHaveLength(1);
    expect(r.accounts[0]).toMatchObject({ id: ids[0], name: 'Matteo' });
    expect(r.accounts[0].auto).toBeUndefined();
    expect(store.getItem('sdrogopoli-profilo')).toBe('{"title":"vecchio"}');
  });

  it('senza proprietario è "senza nome" e prende il nome alla prima partita finita', () => {
    expect(start().accounts[0].auto).toBe(true);
    store.setItem(OWNER_KEY, 'Anna');
    const r = ensureAccounts(store).registry!;
    expect(r.accounts[0]).toMatchObject({ name: 'Anna' });
    expect(r.accounts[0].auto).toBeUndefined();
  });

  it('non si crea due volte', () => {
    start('Matteo');
    expect(ensureAccounts(store, new Date(), () => ids[1]).registry!.accounts.map((a) => a.id)).toEqual([ids[0]]);
  });
});

describe('cambiare account', () => {
  it('ognuno ha le sue preferenze; partita e tabelloni restano in comune', () => {
    start('Matteo');
    expect(createAccount(store, 'Giulia', { id: ids[1] }).code).toBe('ok');
    // Giulia parte da zero
    expect(store.getItem('sdrogopoli-profilo')).toBeNull();
    expect(store.getItem('sdrogopoli-profilo~prec')).toBeNull();
    expect(store.getItem('sdrogopoli-aspetto')).toBeNull();
    expect(store.getItem(OWNER_KEY)).toBe('Giulia');
    expect(store.getItem('sdrogopoli-partita')).toBe('{"partita":1}');
    expect(store.getItem('sdrogopoli-tabelloni')).toBe('[]');
    store.setItem('sdrogopoli-aspetto', '[{"character":"mago","color":"#8e44ad"}]');
    // si torna a Matteo: tutto com'era, anche la copia precedente
    expect(switchAccount(store, ids[0]).code).toBe('ok');
    expect(store.getItem('sdrogopoli-profilo')).toBe('{"title":"vecchio"}');
    expect(store.getItem('sdrogopoli-profilo~prec')).toBe('{"title":"prima"}');
    expect(store.getItem('sdrogopoli-aspetto')).toContain('chef');
    expect(store.getItem('sdrogopoli-impostazioni')).toBe('{"lang":"en"}');
    expect(store.getItem(OWNER_KEY)).toBe('Matteo');
    expect(store.getItem(dataKey(ids[0]))).toBeNull();
    expect(readBundle(store, ids[1])!['sdrogopoli-aspetto']).toContain('mago');
    expect(loadRegistry(store)!.active).toBe(ids[0]);
  });

  it('se lo spazio finisce non cambia niente', () => {
    start('Matteo');
    createAccount(store, 'Giulia', { id: ids[1] });
    switchAccount(store, ids[0]);
    const before = new Map(store.data);
    store.failAfter = 0;
    expect(switchAccount(store, ids[1]).code).toBe('quota');
    store.failAfter = Infinity;
    expect(store.data).toEqual(before);
  });

  it('un cambio rimasto a metà si finisce all\'avvio', () => {
    start('Matteo');
    createAccount(store, 'Giulia', { id: ids[1] });
    store.setItem('sdrogopoli-aspetto', '[{"character":"mago"}]');
    // come se il gioco si fosse chiuso dopo aver segnato Matteo ma prima di rimettere i suoi dati
    store.setItem(dataKey(ids[1]), JSON.stringify({ version: 1, data: snapshot(store) }));
    const r = loadRegistry(store)!;
    store.setItem(ACCOUNTS_KEY, JSON.stringify({ ...r, active: ids[0] }));
    finishSwitch(store);
    expect(store.getItem('sdrogopoli-profilo')).toBe('{"title":"vecchio"}');
    expect(store.getItem(dataKey(ids[0]))).toBeNull();
    expect(readBundle(store, ids[1])!['sdrogopoli-aspetto']).toContain('mago');
  });

  it('l\'account senza nome si tiene il nome del proprietario quando si cambia', () => {
    start();
    store.setItem(OWNER_KEY, 'Luca');
    createAccount(store, 'Giulia', { id: ids[1] });
    expect(findByName(loadRegistry(store)!, 'luca')?.id).toBe(ids[0]);
  });
});

describe('creare, rinominare, eliminare', () => {
  it('nomi unici senza maiuscole e spazi, e al massimo MAX_ACCOUNTS', () => {
    start('Matteo');
    expect(createAccount(store, '  matteo ').code).toBe('nameTaken');
    expect(createAccount(store, '   ').code).toBe('badName');
    for (let i = 1; i < MAX_ACCOUNTS; i++) expect(createAccount(store, `G${i}`).code).toBe('ok');
    expect(createAccount(store, 'Troppi').code).toBe('full');
  });

  it('i traguardi di un amico passano al suo nuovo account', () => {
    start('Matteo');
    createAccount(store, 'Giulia', { id: ids[1], seed: { 'sdrogopoli-profilo': '{"title":"amica"}', 'sdrogopoli-partita': 'no' } });
    expect(store.getItem('sdrogopoli-profilo')).toBe('{"title":"amica"}');
    expect(store.getItem('sdrogopoli-partita')).toBe('{"partita":1}');
  });

  it('rinominare cambia anche il nome del proprietario', () => {
    start('Matteo');
    expect(renameAccount(store, ids[0], 'Teo').code).toBe('ok');
    expect(store.getItem(OWNER_KEY)).toBe('Teo');
    createAccount(store, 'Giulia', { id: ids[1] });
    expect(renameAccount(store, ids[0], 'giulia').code).toBe('nameTaken');
  });

  it('l\'ultimo account non si elimina; quello in uso passa a un altro', () => {
    start('Matteo');
    expect(removeAccount(store, ids[0]).code).toBe('last');
    createAccount(store, 'Giulia', { id: ids[1] });
    expect(removeAccount(store, ids[1]).code).toBe('ok');
    const r = loadRegistry(store)!;
    expect(r.accounts.map((a) => a.id)).toEqual([ids[0]]);
    expect(store.getItem('sdrogopoli-profilo')).toBe('{"title":"vecchio"}');
    expect([...store.data.keys()].some((k) => k.startsWith('sdrogopoli-account-dati:'))).toBe(false);
  });
});

describe('preferenze di un account non in uso', () => {
  it('si scrivono nel suo pacchetto', () => {
    const r = start('Matteo');
    createAccount(store, 'Giulia', { id: ids[1] });
    const r2 = loadRegistry(store)!;
    expect(writeAccountKey(store, r2, ids[0], 'sdrogopoli-profilo', '{"title":"nuovo"}')).toBe('ok');
    expect(readBundle(store, ids[0])!['sdrogopoli-profilo']).toBe('{"title":"nuovo"}');
    expect(writeAccountKey(store, r2, ids[0], 'sdrogopoli-partita', 'x')).toBe('unknown');
    expect(r.active).toBe(ids[0]);
  });
});

describe('PIN', () => {
  it('si conserva solo l\'impronta e si controlla', async () => {
    start('Matteo');
    expect(validPin('12')).toBe(false);
    expect(validPin('1234')).toBe(true);
    const pin = await makePin('4321');
    expect(JSON.stringify(pin)).not.toContain('4321');
    setAccountPin(store, ids[0], pin);
    const a = loadRegistry(store)!.accounts[0];
    expect(await checkPin(a, '4321')).toBe(true);
    expect(await checkPin(a, '1234')).toBe(false);
    setAccountPin(store, ids[0], null);
    expect(loadRegistry(store)!.accounts[0].pin).toBeUndefined();
  });
});

// prefs.ts: chi gioca con il nome di un altro account ritrova i suoi traguardi lì
describe('traguardi per nome', () => {
  it('loadProgressFor e saveProgressFor usano l\'account con quel nome', async () => {
    vi.stubGlobal('localStorage', store);
    const prefs = await import('../src/ui/prefs');
    start('Matteo');
    createAccount(store, 'Giulia', { id: ids[1] });
    switchAccount(store, ids[0]);
    const p = prefs.emptyProgress();
    p.title = '';
    p.profile.games = 3;
    prefs.saveProgressFor('giulia', p);
    expect(prefs.loadFriends()).toEqual({});
    expect(prefs.loadProgressFor('Giulia').profile.games).toBe(3);
    vi.unstubAllGlobals();
  });
});
