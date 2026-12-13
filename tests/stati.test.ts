// Ciclo 3 (L12): gli stati di prova in tests/fixtures/ciclo3/ sono validi. Ogni partita si apre
// come salvataggio, il registro rigiocato arriva allo stato salvato, il punto dichiarato è quello
// vero e la ripresa (sdrogopoli-ripresa) torna. Per rigenerarli: npm run stati (sempre uguali).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { boardChoice, cards } from '../src/data';
import { readSave, replay, type GameContext } from '../src/engine';
import { parseResume, resumePoint, consistent, tableSnapshot } from '../src/progression/resume';
import { parseCampaign } from '../src/progression/campaign';
import type { Fixture } from '../scripts/lib/stati';

const DIR = new URL('./fixtures/ciclo3/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (f: string) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) as Fixture;

const NEEDED = [
  'inizio', 'asta', 'scambio-aperto', 'carta', 'caserma', 'costruzione', 'progetto-fase-0', 'progetto-fase-1', 'progetto-fase-2', 'progetto-fase-3',
  'catena-scelta', 'previsione-deficit', 'debito', 'fallimento', 'fine-ultimo-rimasto', 'fine-giri', 'fine-patrimonio', 'fine-quartieri',
  'campagna-in-corso', 'campagna-finita', 'allenamento', 'replay-lungo', 'telefono-collegato', 'telefono-scollegato', 'otto-giocatori',
];

describe('stati di prova del ciclo 3', () => {
  it('ci sono tutti', () => {
    expect(files.map((f) => f.replace(/\.json$/, '')).sort()).toEqual([...NEEDED].sort());
  });

  for (const f of files) {
    it(f, () => {
      const fx = load(f);
      expect(fx.nome + '.json').toBe(f);
      expect(fx.descrizione.length).toBeGreaterThan(10);
      expect(fx.localStorage['sdrogopoli-benvenuto']).toBe('1');
      const saveText = fx.localStorage['sdrogopoli-partita'];
      if (saveText) {
        const raw = JSON.parse(saveText);
        const ctx: GameContext = { board: boardChoice(raw.board).data, cards };
        const file = readSave(raw, ctx, 1)!;
        expect(file).not.toBeNull();
        expect(JSON.stringify(replay(file.initial, file.actions, ctx))).toBe(JSON.stringify(file.state));
        expect(resumePoint(file.state, ctx)).toBe(fx.punto);
      }
      const resumeText = fx.localStorage['sdrogopoli-ripresa'];
      if (resumeText) {
        const rec = parseResume(JSON.parse(resumeText))!;
        expect(rec).not.toBeNull();
        const ctx: GameContext = { board: boardChoice(rec.board).data, cards };
        expect(consistent(rec, ctx)).toBe(true);
        expect(resumePoint(rec.state, ctx)).toBe(fx.punto);
        if (rec.kind === 'phones') expect(tableSnapshot(rec)!.phoneSeats).toEqual([1]);
      }
      const campaign = fx.localStorage['sdrogopoli-campagna'];
      if (campaign) expect(parseCampaign(JSON.parse(campaign))).toEqual(JSON.parse(campaign));
    });
  }

  it('punti diversi per le situazioni chiave', () => {
    const point = (n: string) => load(`${n}.json`).punto;
    expect(point('asta')).toBe('auction');
    expect(point('scambio-aperto')).toBe('trade');
    expect(point('carta')).toBe('cardChoice');
    expect(point('catena-scelta')).toBe('chain');
    expect(point('debito')).toBe('debt');
    for (const n of ['fine-ultimo-rimasto', 'fine-giri', 'fine-patrimonio', 'fine-quartieri', 'replay-lungo']) expect(point(n)).toBe('gameOver');
    const eight = JSON.parse(load('otto-giocatori.json').localStorage['sdrogopoli-partita']);
    expect(eight.state.players).toHaveLength(8);
    const long = JSON.parse(load('replay-lungo.json').localStorage['sdrogopoli-partita']);
    expect(long.actions.length).toBeGreaterThanOrEqual(1500);
    const done = JSON.parse(load('campagna-finita.json').localStorage['sdrogopoli-campagna']);
    expect(done.current).toBeUndefined();
    expect(Object.keys(done.stages).length).toBeGreaterThanOrEqual(10);
    expect(load('telefono-collegato.json').telefono).toEqual({ key: 'chiave-telefono-1', seat: 1, code: 'statoprova1' });
    expect(load('telefono-scollegato.json').telefono).toBeUndefined();
  });
});
