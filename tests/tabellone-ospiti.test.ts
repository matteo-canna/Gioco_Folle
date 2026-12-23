// Tabelloni fatti con l'editor e modello "Torino": cifre coerenti e stessi dati sui telefoni collegati.
import { afterEach, describe, expect, it } from 'vitest';
import { addCustomBoard, applyModel, boardChoice, BOARDS, cards, removeCustomBoard, visitBoard } from '../src/data';
import { validateBoard, withPrice, type BoardData } from '../src/engine';
import { GuestRoom } from '../src/net/guest';
import { HostRoom } from '../src/net/host';
import { FakeNetwork } from '../src/net/transport';

const model = (from: BoardData): BoardData => ({
  ...structuredClone(from),
  title: 'Torino',
  spaces: from.spaces.map((s, i) => ({ ...('price' in s ? withPrice(s, Math.round(s.price * 1.2)) : s), name: `Via ${i}` })),
});

afterEach(() => {
  visitBoard(null);
  removeCustomBoard('mio-prova');
});

describe('modello Torino sulle mappe illustrate', () => {
  it('copia nomi e tutta l\'economia, e il risultato resta valido', () => {
    const torino = model(BOARDS[1].data);
    for (const { data } of BOARDS) {
      const out = applyModel(data, torino.spaces)!;
      expect(validateBoard(out, cards).ok).toBe(true);
      out.spaces.forEach((s, i) => {
        const m = torino.spaces[i];
        expect(s.id).toBe(data.spaces[i].id);
        expect(s.name).toBe(m.name);
        for (const k of ['price', 'mortgage', 'rent', 'housePrice'] as const)
          if (k in s) expect((s as unknown as Record<string, unknown>)[k]).toEqual((m as unknown as Record<string, unknown>)[k]);
      });
    }
  });

  it('con cifre rotte tiene quelle della mappa, con caselle diverse non si applica', () => {
    const data = BOARDS[0].data;
    const broken = model(data).spaces.map((s) => ('rent' in s ? { ...s, rent: [9, 1] } : s));
    const out = applyModel(data, broken)!;
    expect(out.spaces.map((s) => ('rent' in s ? s.rent : 0))).toEqual(data.spaces.map((s) => ('rent' in s ? s.rent : 0)));
    expect(out.spaces[1].name).toBe('Via 1');
    expect(applyModel(data, model(data).spaces.slice(1))).toBeNull();
  });
});

describe('tabellone di chi ospita sui dispositivi collegati', () => {
  function join(boardId: string, data: BoardData) {
    const net = new FakeNetwork();
    const host = new HostRoom(net.join('schermo'), { board: data, cards }, 'Schermo', null, undefined, boardId);
    const guest = new GuestRoom(net.join('tel'), 'Bea', null, 'chiave');
    const got: { id: string; data?: BoardData }[] = [];
    guest.onBoard = (id, d) => got.push({ id, data: d });
    net.flush();
    return { net, host, got };
  }

  it('un tabellone dell\'editor arriva intero', () => {
    const data = model(BOARDS[0].data);
    delete data.cards;
    addCustomBoard('mio-prova', data);
    const { got } = join('mio-prova', data);
    expect(got).toHaveLength(1);
    removeCustomBoard('mio-prova');
    visitBoard(got[0].id, got[0].data);
    expect(boardChoice('mio-prova').data.spaces).toEqual(data.spaces);
  });

  it('una mappa del gioco con nomi e cifre propri arriva una volta sola; uscendo torna quella normale', () => {
    const own = BOARDS[0];
    const plain = own.data;
    const mine = applyModel(plain, model(plain).spaces)!;
    own.localNames = true;
    let r;
    try {
      r = join(own.id, mine);
      r.host.setComputers(1);
      r.net.flush();
    } finally {
      delete own.localNames;
    }
    expect(r.got).toHaveLength(1);
    visitBoard(r.got[0].id, r.got[0].data);
    expect(boardChoice(own.id).data.spaces).toEqual(mine.spaces);
    expect(boardChoice(own.id).data.cards).toEqual(plain.cards);
    visitBoard(null);
    expect(boardChoice(own.id).data).toBe(plain);
  });

  it('le mappe del gioco non mandano dati in più', () => {
    expect(join(BOARDS[0].id, BOARDS[0].data).got).toHaveLength(0);
    expect(join(BOARDS[2].id, BOARDS[2].data).got).toEqual([{ id: BOARDS[2].id, data: undefined }]);
  });
});
