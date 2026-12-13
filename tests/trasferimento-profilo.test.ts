// Ciclo 3 (L9): profilo su un altro dispositivo con il QR. Nessun dato prima che entrambi abbiano
// confermato, anteprima con il riassunto, import idempotente, rifiuti, versioni diverse, tempo
// scaduto e dispositivi estranei nella stanza.
import { describe, expect, it } from 'vitest';
import { FakeNetwork, type FakeTransport } from '../src/net/transport';
import { mergeRules, parseTransferHash, ProfileReceiver, ProfileSender, transferCode, transferLink, TRANSFER_VERSION, type TransferMessage } from '../src/net/profileTransfer';
import { bundleFile, loadImported, type ProgressOps, type SaveBundle } from '../src/progression/saveBundle';
import { emptyCampaign } from '../src/progression/campaign';
import { emptySpecs } from '../src/progression/specializations';
import { emptyChallenges } from '../src/progression/challenges';
import { emptyProgress, parseProgress, type Progress } from '../src/ui/prefs';
import { mergeProgress } from '../src/ui/profile';
import type { StorageLike } from '../src/progression/safeStore';
import type { TransferCode } from '../src/contracts/cycle3';

class Store implements StorageLike {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const ops: ProgressOps<Progress> = {
  parse: parseProgress,
  merge: mergeProgress,
  count: (p) => ({ games: p.profile.games, unlocked: p.unlocked, title: p.title }),
};

const bundle = (progress = emptyProgress()): SaveBundle<Progress> => ({ progress, campaign: emptyCampaign(), specs: emptySpecs(), challenges: emptyChallenges() });

function richProgress(): Progress {
  const p = emptyProgress();
  p.profile.games = 12;
  p.profile.wins = 5;
  p.unlocked = ['prima-vittoria'];
  return p;
}

function timers() {
  const list: { fn: () => void; id: number }[] = [];
  let ids = 0;
  return {
    setTimer: (fn: () => void) => (list.push({ fn, id: ++ids }), ids),
    clearTimer: (id: unknown) => {
      const i = list.findIndex((x) => x.id === id);
      if (i >= 0) list.splice(i, 1);
    },
    fireAll: () => list.splice(0).forEach((x) => x.fn()),
  };
}

// Registra ogni messaggio del passaggio, per controllare che i dati non partano prima del tempo.
function room() {
  const net = new FakeNetwork();
  const log: { from: string; to: string; msg: TransferMessage }[] = [];
  net.fault = (from, to, msg) => (log.push({ from, to, msg: msg as unknown as TransferMessage }), 'ok');
  return { net, log };
}

function pair(store = new Store(), mine = bundle(), rules?: { name: string; fields: Record<string, string | boolean> }[]) {
  const { net, log } = room();
  const file = JSON.stringify(bundleFile(bundle(richProgress())));
  const sender = new ProfileSender(net.join('vecchio'), file, { rules: [{ name: 'Casa mia', fields: { parkPot: true } }], ...timers() });
  const receiver = new ProfileReceiver(net.join('nuovo'), { mine, ops, store, rules, ...timers() });
  net.flush();
  return { net, log, sender, receiver, store, file };
}

describe('profilo su un altro dispositivo', () => {
  it('collegati, conferme di tutti e due, anteprima, import', () => {
    const t = pair(new Store(), bundle(), []);
    const seenR: TransferCode[] = [];
    t.receiver.onStatus((s) => seenR.push(s.code));
    expect(t.sender.status.code).toBe('connected');
    expect(t.receiver.status.code).toBe('connected');
    // solo uno conferma: nessun dato parte
    t.sender.confirm();
    t.net.flush();
    expect(t.log.some((x) => x.msg.t === 'tx-data')).toBe(false);
    expect(t.receiver.status.code).toBe('connected');
    t.receiver.confirm();
    t.net.flush();
    expect(t.log.filter((x) => x.msg.t === 'tx-data')).toHaveLength(1);
    expect(t.sender.status.code).toBe('sent');
    expect(t.receiver.status.code).toBe('preview');
    expect(t.receiver.status.summary!.adds.games).toBe(12);
    expect(t.receiver.status.summary!.adds.rules).toBe(1);
    // l'anteprima non scrive nulla
    expect(t.store.data.size).toBe(0);
    t.receiver.confirm();
    t.net.flush();
    expect(t.receiver.status.code).toBe('applied');
    expect(t.sender.status.code).toBe('applied');
    expect(parseProgress(t.store.data.get('sdrogopoli-profilo')!).profile.games).toBe(12);
    expect(JSON.parse(t.store.data.get('sdrogopoli-regole-salvate')!)).toEqual([{ name: 'Casa mia', fields: { parkPot: true } }]);
    expect(seenR).toEqual(['preview', 'applied']);
  });

  it('rifare lo stesso passaggio non somma due volte', () => {
    const store = new Store();
    const first = pair(store, bundle(), []);
    first.sender.confirm();
    first.receiver.confirm();
    first.net.flush();
    first.receiver.confirm();
    first.net.flush();
    expect(first.receiver.status.code).toBe('applied');
    const mine = bundle(parseProgress(store.data.get('sdrogopoli-profilo')!));
    const again = pair(store, mine, [{ name: 'Casa mia', fields: { parkPot: true } }]);
    again.sender.confirm();
    again.receiver.confirm();
    again.net.flush();
    expect(again.receiver.status.code).toBe('nothingNew');
    expect(again.sender.status.code).toBe('nothingNew');
    expect(parseProgress(store.data.get('sdrogopoli-profilo')!).profile.games).toBe(12);
    expect(loadImported(store)).toHaveLength(1);
  });

  it('chi rifiuta ferma tutto, da una parte o dall\'altra', () => {
    const a = pair();
    a.sender.decline();
    a.net.flush();
    expect(a.sender.status.code).toBe('declined');
    expect(a.receiver.status.code).toBe('declined');
    expect(a.log.some((x) => x.msg.t === 'tx-data')).toBe(false);
    const b = pair();
    b.sender.confirm();
    b.receiver.confirm();
    b.net.flush();
    b.receiver.decline();
    b.net.flush();
    expect(b.sender.status.code).toBe('declined');
    expect(b.store.data.size).toBe(0);
  });

  it('dati rovinati, versioni diverse, tempo scaduto', () => {
    const { net } = room();
    const bad = new ProfileSender(net.join('a'), '{"kind":"altro"}', timers());
    const rec = new ProfileReceiver(net.join('b'), { mine: bundle(), ops, store: new Store(), ...timers() });
    net.flush();
    bad.confirm();
    rec.confirm();
    net.flush();
    expect(rec.status.code).toBe('invalid');
    expect(bad.status.code).toBe('invalid');

    const r2 = room();
    const old = r2.net.join('vecchia-versione') as FakeTransport;
    const rec2 = new ProfileReceiver(r2.net.join('b'), { mine: bundle(), ops, store: new Store(), ...timers() });
    r2.net.flush();
    old.send({ t: 'tx-hello', v: TRANSFER_VERSION + 1, role: 'sender' } as never, 'b');
    r2.net.flush();
    expect(rec2.status.code).toBe('versionMismatch');

    const tm = timers();
    const r3 = room();
    const alone = new ProfileReceiver(r3.net.join('solo'), { mine: bundle(), ops, store: new Store(), ...tm });
    tm.fireAll();
    expect(alone.status.code).toBe('timeout');
  });

  it('un terzo dispositivo nella stanza non riceve né manda niente', () => {
    const t = pair(new Store(), bundle(), []);
    const intruder = t.net.join('estraneo') as FakeTransport;
    t.net.flush();
    intruder.send({ t: 'tx-hello', v: TRANSFER_VERSION, role: 'sender' } as never);
    intruder.send({ t: 'tx-data', file: JSON.stringify(bundleFile(bundle(richProgress()))) } as never);
    t.net.flush();
    t.sender.confirm();
    t.receiver.confirm();
    t.net.flush();
    expect(t.log.filter((x) => x.to === 'estraneo' && x.msg.t === 'tx-data')).toHaveLength(0);
    expect(t.receiver.status.summary!.adds.games).toBe(12);
  });

  it('codice, link e regole', () => {
    const code = transferCode(() => 0.5);
    expect(code).toHaveLength(10);
    expect(parseTransferHash('#trasferisci=' + code)).toBe(code);
    expect(parseTransferHash('#tabellone=x')).toBeNull();
    expect(parseTransferHash('#trasferisci=<script>')).toBeNull();
    expect(transferLink('https://x.y/gioco/#vecchio', code)).toBe('https://x.y/gioco/#trasferisci=' + code);
    const m = mergeRules([{ name: 'A', fields: {} }], [{ name: 'a', fields: { x: true } }, { name: 'B', fields: { ok: 'si', 'cattivo!': 1 } }, null, { name: '' }]);
    expect(m.added).toBe(1);
    expect(m.list).toEqual([{ name: 'A', fields: {} }, { name: 'B', fields: { ok: 'si' } }]);
  });
});
