import { afterEach, describe, expect, it } from 'vitest';
import { addCustomBoard, board, removeCustomBoard, setBoard } from '../src/data';
import { cardText, jailName, loadLang, setLang, t } from '../src/i18n';
import { px } from '../src/ui/phone/texts';

const conPrigione = (name: string) => {
  const data = structuredClone(board);
  data.spaces.find((s) => s.type === 'jail')!.name = name;
  addCustomBoard('prova-prigione', data);
  setBoard('prova-prigione');
};

describe('la prigione si chiama come la sua casella', () => {
  afterEach(() => { removeCustomBoard('prova-prigione'); setBoard(undefined); setLang('it'); });

  it('nel registro, nelle carte e sul telefono, senza la nota tra parentesi', () => {
    setBoard('lago');
    expect(jailName()).toBe('Mazzini Bar');
    expect(t('log.toJail', { name: 'Ada' })).toBe('Ada va a Mazzini Bar!');
    expect(t('player.inJail')).toBe('Fermo a Mazzini Bar');
    expect(cardText('sorte-09')).toContain('Vai a Mazzini Bar.');
    expect(px('jail')).toBe('Sei fermo a Mazzini Bar');
  });

  it('anche in inglese e spagnolo', async () => {
    for (const lang of ['en', 'es'] as const) {
      await loadLang(lang);
      setLang(lang);
      for (const text of [t('log.toJail', { name: 'Ada' }), t('player.inJail'), cardText('sorte-09'), px('jail')]) {
        expect(text).toContain(jailName());
        expect(text).not.toMatch(/\{|Barracks|Cuartel/);
      }
    }
  });

  it('segue i tabelloni dell\'editor, mette "ad" davanti alla A e non lascia passare HTML', () => {
    conPrigione('Alcatraz (solo in visita)');
    expect(t('log.toJail', { name: 'Ada' })).toBe('Ada va ad Alcatraz!');
    expect(cardText('sorte-09')).toContain('Vai ad Alcatraz.');
    conPrigione('<img src=x>Bar');
    expect(t('player.inJail')).not.toMatch(/[<>]/);
  });
});
