import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { backupKey, migrate, readText, safeRead, safeRemove, safeWrite, type StorageLike } from '../src/progression/safeStore';
import { applyImport, bundleFile, loadCampaign, loadImported, previewImport, saveCampaign, type ProgressOps, type SaveBundle } from '../src/progression/saveBundle';
import { emptyCampaign, parseCampaign } from '../src/progression/campaign';
import { emptySpecs, parseSpecs } from '../src/progression/specializations';
import { emptyChallenges, parseChallenges } from '../src/progression/challenges';
import { emptyProgress, parseProgress, type Progress } from '../src/ui/prefs';
import { mergeProgress, parseProfileFile } from '../src/ui/profile';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/ciclo2/${name}`, import.meta.url), 'utf8');

// Archivio finto: limite di spazio, scritture rotte a metà, accesso negato.
class FakeStore implements StorageLike {
  data = new Map<string, string>();
  limit = Infinity;
  truncateNext = false;
  broken = false;
  writes = 0;
  used(): number {
    let n = 0;
    for (const [k, v] of this.data) n += (k.length + v.length) * 2;
    return n;
  }
  getItem(k: string) {
    if (this.broken) throw new Error('SecurityError');
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    if (this.broken) throw new Error('SecurityError');
    const before = this.data.get(k);
    const next = this.used() - (before !== undefined ? (k.length + before.length) * 2 : 0) + (k.length + v.length) * 2;
    if (next > this.limit) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    this.writes++;
    if (this.truncateNext) {
      this.truncateNext = false;
      this.data.set(k, v.slice(0, Math.floor(v.length / 2)));
      return;
    }
    this.data.set(k, v);
  }
  removeItem(k: string) {
    if (this.broken) throw new Error('SecurityError');
    this.data.delete(k);
  }
}

const ops: ProgressOps<Progress> = {
  parse: parseProgress,
  merge: mergeProgress,
  count: (p) => ({ games: p.profile.games, unlocked: p.unlocked, title: p.title }),
};

const KEY = 'sdrogopoli-profilo';

function bundle(progress = emptyProgress()): SaveBundle<Progress> {
  return { progress, campaign: emptyCampaign(), specs: emptySpecs(), challenges: emptyChallenges() };
}

describe('scrittura sicura', () => {
  it('tiene la copia precedente e non scrive testo che non è JSON', () => {
    const s = new FakeStore();
    expect(safeWrite(s, KEY, '{"a":1}').code).toBe('ok');
    expect(safeWrite(s, KEY, '{"a":2}').code).toBe('ok');
    expect(s.data.get(backupKey(KEY))).toBe('{"a":1}');
    expect(safeWrite(s, KEY, '{"a":').code).toBe('invalid');
    expect(s.data.get(KEY)).toBe('{"a":2}');
    expect(safeWrite(s, KEY, '{"a":2}').code).toBe('unchanged');
  });

  it('con lo spazio finito resta la copia di prima', () => {
    const s = new FakeStore();
    safeWrite(s, KEY, JSON.stringify({ v: 'x'.repeat(100) }));
    s.limit = s.used() + 300;
    const r = safeWrite(s, KEY, JSON.stringify({ v: 'y'.repeat(1000) }));
    expect(r.code).toBe('quota');
    expect(JSON.parse(s.data.get(KEY)!).v).toBe('x'.repeat(100));
  });

  it('se la copia precedente occupa lo spazio che serve, la toglie e riprova', () => {
    const s = new FakeStore();
    safeWrite(s, KEY, JSON.stringify({ v: 'x'.repeat(100) }));
    // c'è spazio per la nuova principale solo senza la copia precedente
    s.limit = s.used() + 260;
    const r = safeWrite(s, KEY, JSON.stringify({ v: 'y'.repeat(200) }));
    expect(r.code).toBe('ok');
    expect(JSON.parse(s.data.get(KEY)!).v).toBe('y'.repeat(200));
  });

  it('una scrittura incompleta non resta al posto di quella buona', () => {
    const s = new FakeStore();
    safeWrite(s, KEY, '{"ok":true}');
    s.truncateNext = false;
    // la copia precedente si scrive bene, la principale a metà
    const realSet = s.setItem.bind(s);
    let n = 0;
    s.setItem = (k, v) => {
      if (k === KEY && n++ === 0) s.truncateNext = true;
      realSet(k, v);
    };
    expect(safeWrite(s, KEY, '{"ok":false,"lungo":"' + 'z'.repeat(50) + '"}').code).toBe('invalid');
    expect(s.data.get(KEY)).toBe('{"ok":true}');
  });

  it('senza archivio non lancia errori', () => {
    const s = new FakeStore();
    s.broken = true;
    expect(safeWrite(s, KEY, '{}').code).toBe('unavailable');
    expect(safeWrite(null, KEY, '{}').code).toBe('unavailable');
    expect(safeRead(s, KEY, { parse: (r) => r }).code).toBe('unavailable');
    expect(safeRemove(s, KEY)).toBe('unavailable');
  });
});

describe('lettura e recupero', () => {
  it('se la principale è rotta usa la copia precedente', () => {
    const s = new FakeStore();
    safeWrite(s, KEY, '{"games":3}');
    safeWrite(s, KEY, '{"games":4}');
    s.data.set(KEY, '{"games":4'); // rovinata da fuori
    const r = safeRead(s, KEY, { parse: (x) => x as { games: number } });
    expect(r).toMatchObject({ code: 'recovered', from: 'backup', data: { games: 3 } });
    expect(readText(s, KEY)).toBe('{"games":3}');
  });

  it('chiave assente = nessun dato, non un errore', () => {
    expect(safeRead(new FakeStore(), KEY, { parse: (x) => x })).toMatchObject({ code: 'ok', data: null, from: 'none' });
  });

  it('togliere una chiave lascia il suo ultimo valore nella copia precedente', () => {
    const s = new FakeStore();
    safeWrite(s, 'sdrogopoli-partita', '{"turno":5}');
    expect(safeRemove(s, 'sdrogopoli-partita')).toBe('ok');
    expect(s.data.get('sdrogopoli-partita')).toBeUndefined();
    expect(s.data.get(backupKey('sdrogopoli-partita'))).toBe('{"turno":5}');
    // assente resta assente: la copia precedente non resuscita una partita chiusa
    expect(readText(s, 'sdrogopoli-partita')).toBe(null);
  });

  it('un dato di una versione più nuova non si legge e non si sovrascrive', () => {
    const s = new FakeStore();
    s.data.set('sdrogopoli-campagna', JSON.stringify({ version: 99, stages: {} }));
    expect(loadCampaign(s).code).toBe('future');
    expect(saveCampaign(s, emptyCampaign()).code).toBe('future');
    expect(JSON.parse(s.data.get('sdrogopoli-campagna')!).version).toBe(99);
  });

  it('le migrazioni portano un dato vecchio alla versione corrente', () => {
    const out = migrate({ stages: { 'lago-1': { best: 'oro' } } }, 2, { 0: (o) => ({ ...o, contentVersion: 1 }), 1: (o) => ({ ...o, migrated: true }) }) as Record<string, unknown>;
    expect(out).toMatchObject({ version: 2, contentVersion: 1, migrated: true });
    // salvataggio campagna senza "version" (prima bozza) letto lo stesso
    const s = new FakeStore();
    s.data.set('sdrogopoli-campagna', JSON.stringify({ stages: { 'lago-1': { best: 'argento', optional: [true, false], attempts: 1, games: ['g'] } } }));
    expect(loadCampaign(s).data?.stages['lago-1'].best).toBe('argento');
  });
});

describe('profili dei rilasci precedenti', () => {
  for (const name of ['profilo-vecchio.json', 'profilo-pr95.json', 'profilo-pr99.json']) {
    it(`${name} si legge con il lettore attuale`, () => {
      const p = parseProfileFile(fixture(name), parseProgress);
      expect(p).not.toBe(null);
      expect(p!.profile.games).toBeGreaterThan(0);
    });
  }

  it('il file esteso resta leggibile dal lettore del profilo di prima', () => {
    const p = parseProfileFile(fixture('profilo-pr95.json'), parseProgress)!;
    const text = JSON.stringify(bundleFile({ ...bundle(p), campaign: parseCampaign(JSON.parse(fixture('campagna-in-corso.json')).campaign) }));
    expect(parseProfileFile(text, parseProgress)).toEqual(p);
  });
});

describe('import con anteprima', () => {
  it('mostra cosa entra senza scrivere, poi scrive solo alla conferma', () => {
    const s = new FakeStore();
    const prev = previewImport(bundle(), fixture('profilo-pr99.json'), ops);
    expect(prev.summary.code).toBe('ok');
    expect(prev.summary.adds.games).toBe(14);
    expect(s.writes).toBe(0);
    const res = applyImport(s, prev, KEY);
    expect(res.every((r) => r.code === 'ok')).toBe(true);
    expect(parseProgress(s.data.get(KEY)!).profile.games).toBe(14);
  });

  it('lo stesso file importato due volte non somma due volte', () => {
    const s = new FakeStore();
    const mine = parseProfileFile(fixture('profilo-pr95.json'), parseProgress)!;
    const first = previewImport(bundle(mine), fixture('profilo-pr99.json'), ops, loadImported(s));
    applyImport(s, first, KEY, loadImported(s));
    const after = parseProgress(s.data.get(KEY)!);
    expect(after.profile.games).toBe(9 + 14);
    const again = previewImport({ ...bundle(after) }, fixture('profilo-pr99.json'), ops, loadImported(s));
    expect(again.summary.code).toBe('unchanged');
    expect(again.merged).toBe(null);
  });

  it('il proprio profilo reimportato non cambia niente', () => {
    const mine = parseProfileFile(fixture('profilo-pr95.json'), parseProgress)!;
    expect(previewImport(bundle(mine), fixture('profilo-pr95.json'), ops).summary.code).toBe('unchanged');
  });

  it('campagna, specializzazioni e sfide si uniscono e i conflitti si dichiarano', () => {
    const inCorso = JSON.parse(fixture('campagna-in-corso.json'));
    const finita = JSON.parse(fixture('campagna-finita.json'));
    const mine: SaveBundle<Progress> = { progress: emptyProgress(), campaign: parseCampaign(inCorso.campaign), specs: parseSpecs(inCorso.specs), challenges: parseChallenges(inCorso.challenges) };
    const theirs = { progress: emptyProgress(), campaign: parseCampaign(finita.campaign), specs: parseSpecs(finita.specs), challenges: parseChallenges(finita.challenges) };
    const prev = previewImport(mine, JSON.stringify(bundleFile(theirs)), ops);
    expect(prev.summary.code).toBe('ok');
    expect(prev.summary.adds.stages).toBeGreaterThan(0);
    expect(prev.summary.conflicts.some((c) => c.key === 'campaign' && c.resolution === 'merge')).toBe(true);
    expect(Object.keys(prev.merged!.campaign.stages).length).toBe(16);
    // la medaglia migliore resta
    expect(prev.merged!.campaign.stages['lago-1'].best).toBe('oro');
    // ripetere l'unione non cambia niente
    const twice = previewImport(prev.merged!, JSON.stringify(bundleFile(theirs)), ops);
    expect(twice.summary.code).toBe('unchanged');
  });

  it('rifiuta file rotti e file di versioni future', () => {
    expect(previewImport(bundle(), 'non è json', ops).summary.code).toBe('invalid');
    expect(previewImport(bundle(), '{"kind":"altro","progress":{}}', ops).summary.code).toBe('invalid');
    expect(previewImport(bundle(), JSON.stringify({ kind: 'sdrogopoli-profilo', version: 9, progress: {} }), ops).summary.code).toBe('future');
  });

  it("se lo spazio finisce durante l'import i dati di prima restano validi", () => {
    const s = new FakeStore();
    safeWrite(s, KEY, JSON.stringify(emptyProgress()));
    const prev = previewImport(bundle(), fixture('profilo-pr99.json'), ops);
    s.limit = s.used() + 10;
    const res = applyImport(s, prev, KEY);
    expect(res[0].code).toBe('quota');
    expect(parseProgress(s.data.get(KEY)!)).toEqual(emptyProgress());
    expect(loadImported(s)).toEqual([]);
  });
});
