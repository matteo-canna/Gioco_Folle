// C2: campagna di 18 tappe.
import { describe, expect, it } from 'vitest';
import { boardChoice, cards } from '../src/data';
import type { Action, BotProfile, GameContext } from '../src/engine';
import { createStageGame, emptyCampaign, evaluateStage, findStage, medalFor, mergeCampaign, nextStage, parseCampaign, recordStage, setCurrentStage, stageViews, STAGES, validateCampaign } from '../src/progression/campaign';
import type { StageDef, StageOutcome } from '../src/contracts/cycle2';
import logs from './fixtures/ciclo2/registri-campagna.json';
import nuovo from './fixtures/ciclo2/profilo-nuovo.json';
import inCorso from './fixtures/ciclo2/campagna-in-corso.json';
import finita from './fixtures/ciclo2/campagna-finita.json';

const ctxOf = (id: string): GameContext => ({ board: boardChoice(id).data, cards });
const spaceIds = (id: string) => new Set(boardChoice(id).data.spaces.map((s) => s.id));
const registri = logs as unknown as Record<string, { seed: number; profile: BotProfile; actions: Action[] }>;

describe('campagna: dati', () => {
  it('18 tappe, 3 capitoli da 6, valide (riferimenti, caselle, cicli, raggiungibilità)', () => {
    expect(STAGES).toHaveLength(18);
    for (const c of ['lago', 'alpi', 'venti']) expect(STAGES.filter((s) => s.chapter === c)).toHaveLength(6);
    expect(validateCampaign(STAGES, spaceIds)).toEqual([]);
  });

  it('la validazione trova riferimenti rotti, cicli e tappe irraggiungibili', () => {
    const broken: StageDef[] = structuredClone(STAGES as StageDef[]);
    broken[1].requires = ['lago-9'];
    broken[0].requires = ['lago-5'];
    broken[5].next = ['alpi-1', 'lago-1'];
    broken[2].setup.owned = { 'lg-nessuna': [0, 0] };
    const errors = validateCampaign(broken, spaceIds);
    expect(errors.some((e) => e.includes('lago-9'))).toBe(true);
    expect(errors.some((e) => e.includes('ciclo bloccante'))).toBe(true);
    expect(errors.some((e) => e.includes('irraggiungibile'))).toBe(true);
    expect(errors.some((e) => e.includes('lg-nessuna'))).toBe(true);
  });

  it('ogni tappa ha obiettivo principale, due facoltativi, limite, avversari; obiettivi di progetto validi', () => {
    for (const s of STAGES) {
      expect(s.optional).toHaveLength(2);
      expect(s.maxRounds).toBeGreaterThan(0);
      for (const g of [s.main, ...s.optional]) if (g.kind === 'project') expect(g.projectId.startsWith(s.boardId)).toBe(true);
    }
  });
});

describe('campagna: partite', () => {
  it('la partita di una tappa è sempre uguale e usa il tabellone giusto', () => {
    const a = createStageGame('alpi-2', ctxOf('alpi'));
    const b = createStageGame('alpi-2', ctxOf('alpi'));
    expect(a).toEqual(b);
    expect(a.players.map((p) => p.money)).toEqual([1000, 900, 900]);
    expect(a.ownership['al-malga-1']).toEqual({ owner: 1, houses: 1, mortgaged: false });
    expect(a.rules.maxRounds).toBe(12);
    expect(() => createStageGame('alpi-2', ctxOf('lago'))).toThrow();
  });

  it.each(STAGES.map((s) => s.id))('registro riproducibile di completamento legale: %s', (id) => {
    const def = findStage(id)!;
    const log = registri[id];
    expect(log, `manca il registro di ${id}`).toBeTruthy();
    const ctx = ctxOf(def.boardId);
    const initial = createStageGame(id, ctx, 'Tu', log.seed);
    const out = evaluateStage(def, initial, log.actions, ctx);
    expect(out.finished).toBe(true);
    expect(out.main).toBe(true);
    expect(out.medal).not.toBe('none');
  });
});

describe('campagna: avanzamento', () => {
  const win = (stageId: string, optional: [boolean, boolean] = [false, false]): StageOutcome => ({ stageId, main: true, optional, medal: medalFor(true, optional), values: [1, 0, 0], targets: [1, 1, 1], finished: true, rounds: 10 });

  it('profilo nuovo: solo lago-1 disponibile; basta il principale per avanzare; il ramo sblocca la tappa 4', () => {
    let p = emptyCampaign();
    expect(stageViews(p).filter((v) => v.state === 'available').map((v) => v.id)).toEqual(['lago-1']);
    p = recordStage(p, win('lago-1'), 'k1');
    p = recordStage(p, win('lago-2'), 'k2');
    expect(stageViews(p).filter((v) => v.state === 'available').map((v) => v.id)).toEqual(['lago-3a', 'lago-3b']);
    p = recordStage(p, win('lago-3b'), 'k3');
    const v = stageViews(p);
    expect(v.find((x) => x.id === 'lago-4')!.state).toBe('available');
    expect(v.find((x) => x.id === 'lago-3a')!.state).toBe('available'); // l'altro ramo resta rigiocabile
  });

  it('idempotente per partita, medaglie che non peggiorano, facoltativi accumulati', () => {
    let p = recordStage(emptyCampaign(), win('lago-1', [true, false]), 'k1');
    const again = recordStage(p, win('lago-1', [true, false]), 'k1');
    expect(again).toEqual(p);
    p = recordStage(p, { ...win('lago-1', [false, true]), medal: 'argento' }, 'k2');
    expect(p.stages['lago-1']).toMatchObject({ best: 'argento', optional: [true, true], attempts: 2 });
    p = recordStage(p, { ...win('lago-1'), main: false, medal: 'none' }, 'k3');
    expect(p.stages['lago-1'].best).toBe('argento');
  });

  it('riprendere la campagna e unire due profili', () => {
    let p = setCurrentStage(emptyCampaign(), 'lago-1', { version: 2 });
    expect(nextStage(p)).toBe('lago-1');
    p = recordStage(p, win('lago-1'), 'k1');
    expect(p.current).toBeUndefined();
    expect(nextStage(p)).toBe('lago-2');
    const other = recordStage(emptyCampaign(), win('lago-1', [true, true]), 'k9');
    const m = mergeCampaign(p, other);
    expect(m.stages['lago-1'].best).toBe('oro');
    expect(mergeCampaign(m, other)).toEqual(m);
  });

  it('esempi di profilo validi (nuovo, in corso, finito)', () => {
    expect(parseCampaign(nuovo.campaign)).toEqual(emptyCampaign());
    const c = parseCampaign(inCorso.campaign);
    expect(c.current?.stageId).toBe('lago-3a');
    expect(nextStage(c)).toBe('lago-3a');
    const f = parseCampaign(finita.campaign);
    expect(stageViews(f).filter((v) => v.state === 'completed')).toHaveLength(15);
    expect(stageViews(f).every((v) => v.state !== 'locked')).toBe(true);
    expect(parseCampaign({ version: 99, stages: {} })).toEqual(emptyCampaign());
    expect(parseCampaign('rotto')).toEqual(emptyCampaign());
  });
});
