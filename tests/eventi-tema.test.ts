import { describe, it, expect, afterEach } from 'vitest';
import { it as itMsgs } from '../src/i18n/it';
import { en } from '../src/i18n/en';
import { es } from '../src/i18n/es';
import { format, setLang, themedKey, type MsgKey } from '../src/i18n';

// Eventi di quartiere con nome a tema per ogni mappa illustrata
const BOARDS = ['lago', 'alpi', 'venti'];
const EVENTS = ['festa', 'lavori', 'mercatino', 'manutenzione'];

describe('eventi di quartiere a tema', () => {
  afterEach(() => setLang('it'));

  it('ogni mappa ha il suo nome per ogni evento, in tutte le lingue', () => {
    for (const b of BOARDS) for (const e of EVENTS) for (const k of [`event.${b}.${e}`, `log.event.${b}.${e}`]) {
      expect(itMsgs, k).toHaveProperty(k);
      expect(en, k).toHaveProperty(k);
      expect(es, k).toHaveProperty(k);
    }
  });

  it('sceglie la chiave della mappa e ricade su quella generica', () => {
    expect(themedKey('event.festa', 'lago')).toBe('event.lago.festa');
    expect(themedKey('log.event.lavori', 'alpi')).toBe('log.event.alpi.lavori');
    expect(themedKey('event.festa', 'citta')).toBe('event.festa');
    expect(themedKey('card.mapTag', 'lago')).toBe('card.mapTag');
  });

  it('i nomi a tema sono diversi da quelli generici', () => {
    for (const b of BOARDS) for (const e of EVENTS) {
      expect(format('it', `event.${b}.${e}` as MsgKey)).not.toBe((itMsgs as Record<string, string>)[`event.${e}`]);
    }
  });
});
