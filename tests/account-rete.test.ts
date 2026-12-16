// Copia in rete dell'account (src/net/cloudSave.ts) e sua applicazione (src/ui/cloudSync.ts).
import { describe, expect, it, vi } from 'vitest';
import {
  cleanCode,
  cloudKeys,
  downloadPayload,
  fetchLatest,
  newCloudCode,
  openPayload,
  publish,
  sealPayload,
  signEvent,
  uploadPayload,
  validCode,
  verifyEvent,
  type CloudPayload,
  type NostrEvent,
} from '../src/net/cloudSave';

// Relay finto in memoria: tiene per ogni autore l'evento più recente (come un relay vero per i kind 30000-39999).
class FakeRelay {
  stored = new Map<string, NostrEvent>();
  down = false;
  socket = (): WebSocket => {
    const relay = this;
    const ws = {
      onopen: null as null | (() => void),
      onmessage: null as null | ((m: { data: string }) => void),
      onerror: null as null | (() => void),
      send(text: string) {
        const msg = JSON.parse(text);
        const reply = (m: unknown) => setTimeout(() => ws.onmessage?.({ data: JSON.stringify(m) }), 0);
        if (msg[0] === 'EVENT') {
          const e = msg[1] as NostrEvent;
          const old = relay.stored.get(e.pubkey);
          if (!old || old.created_at <= e.created_at) relay.stored.set(e.pubkey, e);
          reply(['OK', e.id, true, '']);
        } else if (msg[0] === 'REQ') {
          for (const a of msg[2].authors) {
            const e = relay.stored.get(a);
            if (e) reply(['EVENT', msg[1], e]);
          }
          reply(['EOSE', msg[1]]);
        }
      },
      close() {},
    };
    setTimeout(() => (relay.down ? ws.onerror?.() : ws.onopen?.()), 0);
    return ws as unknown as WebSocket;
  };
}

const payload = (saved: number, extra: Partial<CloudPayload> = {}): CloudPayload => ({
  v: 1,
  name: 'Matteo',
  saved,
  data: { 'sdrogopoli-aspetto': '[{"character":"mago"}]', 'sdrogopoli-impostazioni': '{"lang":"it"}' },
  game: { 'sdrogopoli-partita': JSON.stringify({ version: 2, actions: Array(300).fill({ type: 'roll' }) }) },
  ...extra,
});

describe('codice dell\'account', () => {
  it('20 caratteri senza lettere che si confondono, letti con tolleranza', () => {
    const code = newCloudCode();
    expect(code).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/);
    expect(code).not.toMatch(/[O0I1]/);
    expect(validCode(code.toLowerCase().replace(/-/g, ' '))).toBe(true);
    expect(validCode('abc')).toBe(false);
    expect(cleanCode(' ab-cd ')).toBe('ABCD');
  });

  it('stesso codice = stesse chiavi; codici diversi = chiavi diverse', async () => {
    const a = await cloudKeys('AAAAA-BBBBB-CCCCC-DDDDD');
    const b = await cloudKeys('aaaaabbbbbcccccddddd');
    const c = await cloudKeys('AAAAA-BBBBB-CCCCC-DDDDE');
    expect(a.pubkey).toBe(b.pubkey);
    expect(a.pubkey).not.toBe(c.pubkey);
    expect(a.pubkey).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('contenuto cifrato', () => {
  it('si apre solo con il codice giusto e non contiene i dati in chiaro', async () => {
    const keys = await cloudKeys(newCloudCode());
    const sealed = await sealPayload(payload(1000), keys);
    expect(sealed).not.toContain('Matteo');
    expect(atob(sealed)).not.toContain('mago');
    expect(await openPayload(sealed, keys)).toEqual(payload(1000));
    expect(await openPayload(sealed, await cloudKeys(newCloudCode()))).toBeNull();
    expect(await openPayload('rovinato', keys)).toBeNull();
  });

  it('la partita compressa resta piccola', async () => {
    const keys = await cloudKeys(newCloudCode());
    expect((await sealPayload(payload(1), keys)).length).toBeLessThan(2000);
  });
});

describe('eventi firmati', () => {
  it('firma valida; contenuto o autore cambiati non passano', async () => {
    const keys = await cloudKeys(newCloudCode());
    const e = await signEvent('ciao', keys, 1700000000);
    expect(await verifyEvent(e, keys.pubkey)).toBe(true);
    expect(await verifyEvent({ ...e, content: 'ciaO' }, keys.pubkey)).toBe(false);
    const other = await cloudKeys(newCloudCode());
    expect(await verifyEvent(e, other.pubkey)).toBe(false);
  });
});

describe('relay', () => {
  it('manda a tutti i relay e ritrova la copia più recente, anche se un relay è giù', async () => {
    const relays = [new FakeRelay(), new FakeRelay(), new FakeRelay()];
    relays[2].down = true;
    const urls = ['a', 'b', 'c'];
    const socket = (url: string) => relays[urls.indexOf(url)].socket();
    const code = newCloudCode();
    const first = await uploadPayload(code, payload(1_700_000_000_000), urls, socket);
    expect(first.accepted).toBe(2);
    await uploadPayload(code, payload(1_700_000_100_000, { name: 'Matteo C' }), ['a'], socket);
    const got = await downloadPayload(code, urls, socket);
    expect(got?.name).toBe('Matteo C');
    expect(got?.game?.['sdrogopoli-partita']).toContain('roll');
    expect(await downloadPayload(newCloudCode(), urls, socket)).toBeNull();
  });

  it('un evento falso messo da altri sul relay viene scartato', async () => {
    const relay = new FakeRelay();
    const keys = await cloudKeys(newCloudCode());
    const good = await signEvent('buono', keys, 100);
    relay.stored.set(keys.pubkey, { ...good, created_at: 200, content: 'falso' });
    expect(await fetchLatest(keys.pubkey, ['a'], relay.socket)).toBeNull();
    relay.stored.set(keys.pubkey, good);
    expect((await fetchLatest(keys.pubkey, ['a'], relay.socket))?.content).toBe('buono');
  });

  it('senza rete si rinuncia dopo l\'attesa', async () => {
    vi.useFakeTimers();
    const silent = () => ({ send() {}, close() {} }) as unknown as WebSocket;
    const keys = await cloudKeys(newCloudCode());
    const e = await signEvent('x', keys, 1);
    const p = publish(e, ['a'], silent, 1000);
    vi.advanceTimersByTime(1500);
    expect(await p).toBe(0);
    vi.useRealTimers();
  });
});

describe('copia applicata al dispositivo', () => {
  class MemoryStorage {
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

  it('preferenze e partita arrivano; la partita che c\'era si conserva', async () => {
    const { applyPayload, currentPayload, payloadHash } = await import('../src/ui/cloudSync');
    const s = new MemoryStorage();
    s.setItem('sdrogopoli-aspetto', '[{"character":"chef"}]');
    s.setItem('sdrogopoli-cielo', 'notte');
    s.setItem('sdrogopoli-partita', '{"mia":1}');
    s.setItem('sdrogopoli-tabelloni', '[]');
    const kept: unknown[] = [];
    expect(applyPayload(s as unknown as Storage, payload(5), (f) => kept.push(f) > 0)).toBe(true);
    expect(s.getItem('sdrogopoli-aspetto')).toContain('mago');
    expect(s.getItem('sdrogopoli-cielo')).toBeNull();
    expect(s.getItem('sdrogopoli-partita')).toContain('roll');
    expect(s.getItem('sdrogopoli-tabelloni')).toBe('[]');
    expect(kept).toEqual([{ mia: 1 }]);
    // stessa copia = stessa impronta, a qualunque ora
    const again = currentPayload(s as unknown as Storage, { id: 'x', name: 'Matteo', created: '', used: '' }, 99);
    expect(payloadHash(again)).toBe(payloadHash(payload(5)));
  });

  it('se la partita di prima non si può conservare, resta quella', async () => {
    const { applyPayload } = await import('../src/ui/cloudSync');
    const s = new MemoryStorage();
    s.setItem('sdrogopoli-partita', '{"mia":1}');
    applyPayload(s as unknown as Storage, payload(5), () => false);
    expect(s.getItem('sdrogopoli-partita')).toBe('{"mia":1}');
    expect(s.getItem('sdrogopoli-aspetto')).toContain('mago');
  });
});
