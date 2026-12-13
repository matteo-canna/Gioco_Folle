// Le 18 tappe della campagna: tre capitoli (Lago, Alpi, Venti) da sei tappe.
// Schema di ogni capitolo: 1 → 2 → (3a | 3b) → 4 → 5 (finale). alpi-1 si sblocca con lago-5,
// venti-1 con alpi-5. Gli id delle caselle sono quelli veri dei tabelloni (src/data/board.<id>.json).
// Testi: chiavi campaign.stage.<id>.title / .text e campaign.goal.<kind> (vedi docs/contratti-ciclo-2.md).
import type { StageDef } from '../contracts/cycle2';

const facile = (style: 'equilibrato' | 'costruttore' | 'collezionista' | 'prudente' | 'mercante' = 'equilibrato') => ({ level: 'facile' as const, style });
const normale = (style: 'equilibrato' | 'costruttore' | 'collezionista' | 'prudente' | 'mercante' = 'equilibrato') => ({ level: 'normale' as const, style });

export const STAGES: readonly StageDef[] = [
  // ---------- Lago: liquidità e rendite ----------
  {
    id: 'lago-1', chapter: 'lago', boardId: 'lago', order: 1, lesson: 'liquidita',
    main: { kind: 'worth', min: 1800, when: 'any' },
    optional: [{ kind: 'minCash', min: 100 }, { kind: 'noMortgage' }],
    maxRounds: 12, setup: { seed: 101 }, opponents: [facile('prudente')],
    next: ['lago-2'], requires: [],
  },
  {
    id: 'lago-2', chapter: 'lago', boardId: 'lago', order: 2, lesson: 'rendite',
    main: { kind: 'rentReceived', min: 250 },
    optional: [{ kind: 'built', min: 4 }, { kind: 'cash', min: 600, when: 'end' }],
    maxRounds: 14, setup: { seed: 102, owned: { 'lg-pescatori-1': [0, 0], 'lg-pescatori-2': [0, 0] } }, opponents: [facile(), facile('collezionista')],
    next: ['lago-3a', 'lago-3b'], requires: ['lago-1'],
  },
  {
    id: 'lago-3a', chapter: 'lago', boardId: 'lago', order: 3, lesson: 'liquidita', branch: 'lago-3',
    main: { kind: 'project', projectId: 'lago-mercato', stage: 2 },
    optional: [{ kind: 'minCash', min: 50 }, { kind: 'worth', min: 2000, when: 'end' }],
    maxRounds: 14, setup: { seed: 103, rules: { projects: true } }, opponents: [facile('prudente'), normale('collezionista')],
    next: ['lago-4'], requires: ['lago-2'],
  },
  {
    id: 'lago-3b', chapter: 'lago', boardId: 'lago', order: 3, lesson: 'rendite', branch: 'lago-3',
    main: { kind: 'groups', count: 1, when: 'any' },
    optional: [{ kind: 'houses', min: 6, when: 'any' }, { kind: 'rentReceived', min: 400 }],
    maxRounds: 16, setup: { seed: 104, owned: { 'lg-darsena-1': [0, 0], 'lg-darsena-2': [0, 0] } }, opponents: [facile(), normale('prudente')],
    next: ['lago-4'], requires: ['lago-2'],
  },
  {
    id: 'lago-4', chapter: 'lago', boardId: 'lago', order: 4, lesson: 'liquidita',
    main: { kind: 'survive' },
    optional: [{ kind: 'chains', min: 1 }, { kind: 'cash', min: 700, when: 'end' }],
    maxRounds: 14, setup: { seed: 105, money: [900, 1500, 1500], rules: { chains: true, events: true } }, opponents: [normale('costruttore'), normale()],
    next: ['lago-5'], requires: ['lago-3a', 'lago-3b'],
  },
  {
    id: 'lago-5', chapter: 'lago', boardId: 'lago', order: 5, lesson: 'rendite', finale: true,
    main: { kind: 'win' },
    optional: [{ kind: 'project', projectId: 'lago-mercato', stage: 1 }, { kind: 'rentReceived', min: 600 }],
    maxRounds: 18, setup: { seed: 106, rules: { projects: true, chains: true, events: true } }, opponents: [facile(), normale('prudente'), facile('mercante')],
    next: ['alpi-1'], requires: ['lago-4'],
  },

  // ---------- Alpi: pianificazione edilizia e riserve ----------
  {
    id: 'alpi-1', chapter: 'alpi', boardId: 'alpi', order: 1, lesson: 'pianificazione',
    main: { kind: 'houses', min: 4, when: 'any' },
    optional: [{ kind: 'minCash', min: 50 }, { kind: 'noMortgage' }],
    maxRounds: 12, setup: { seed: 201, money: [900, 1500], owned: { 'al-alpeggio-1': [0, 0], 'al-alpeggio-2': [0, 0] } }, opponents: [facile('prudente')],
    next: ['alpi-2'], requires: ['lago-5'],
  },
  {
    id: 'alpi-2', chapter: 'alpi', boardId: 'alpi', order: 2, lesson: 'riserve',
    main: { kind: 'survive' },
    optional: [{ kind: 'cash', min: 300, when: 'end' }, { kind: 'minCash', min: 0 }],
    maxRounds: 12,
    setup: { seed: 202, money: [1000, 900, 900], owned: { 'al-malga-1': [1, 1], 'al-malga-2': [1, 1], 'al-malga-3': [1, 1], 'al-chalet-1': [2, 0], 'al-chalet-2': [2, 0], 'al-chalet-3': [2, 0] } },
    opponents: [normale('costruttore'), facile('costruttore')],
    next: ['alpi-3a', 'alpi-3b'], requires: ['alpi-1'],
  },
  {
    id: 'alpi-3a', chapter: 'alpi', boardId: 'alpi', order: 3, lesson: 'pianificazione', branch: 'alpi-3',
    main: { kind: 'houses', min: 9, when: 'any' },
    optional: [{ kind: 'rentReceived', min: 400 }, { kind: 'noMortgage' }],
    maxRounds: 16, setup: { seed: 203, money: [700, 1500, 1500], owned: { 'al-bosco-1': [0, 0], 'al-bosco-2': [0, 0], 'al-bosco-3': [0, 0] } }, opponents: [facile(), normale('prudente')],
    next: ['alpi-4'], requires: ['alpi-2'],
  },
  {
    id: 'alpi-3b', chapter: 'alpi', boardId: 'alpi', order: 3, lesson: 'riserve', branch: 'alpi-3',
    main: { kind: 'project', projectId: 'alpi-stazione', stage: 2 },
    optional: [{ kind: 'minCash', min: 50 }, { kind: 'survive' }],
    maxRounds: 16, setup: { seed: 204, rules: { projects: true } }, opponents: [facile('prudente'), normale()],
    next: ['alpi-4'], requires: ['alpi-2'],
  },
  {
    id: 'alpi-4', chapter: 'alpi', boardId: 'alpi', order: 4, lesson: 'pianificazione',
    main: { kind: 'groups', count: 2, when: 'any' },
    optional: [{ kind: 'chains', min: 1 }, { kind: 'built', min: 6 }],
    maxRounds: 16,
    setup: { seed: 205, owned: { 'al-cunicoli-1': [0, 0], 'al-cunicoli-2': [0, 0], 'al-cunicoli-3': [0, 0], 'al-cascate-1': [0, 0], 'al-cascate-2': [0, 0] }, rules: { chains: true, events: true } },
    opponents: [normale(), normale('collezionista')],
    next: ['alpi-5'], requires: ['alpi-3a', 'alpi-3b'],
  },
  {
    id: 'alpi-5', chapter: 'alpi', boardId: 'alpi', order: 5, lesson: 'riserve', finale: true,
    main: { kind: 'win' },
    optional: [{ kind: 'project', projectId: 'alpi-stazione', stage: 1 }, { kind: 'houses', min: 8, when: 'any' }],
    maxRounds: 18, setup: { seed: 206, rules: { projects: true, chains: true, events: true } }, opponents: [facile('costruttore'), normale('prudente'), facile()],
    next: ['venti-1'], requires: ['alpi-4'],
  },

  // ---------- Venti: aste e scambi ----------
  {
    id: 'venti-1', chapter: 'venti', boardId: 'venti', order: 1, lesson: 'aste',
    main: { kind: 'auctionsWon', min: 1 },
    optional: [{ kind: 'cash', min: 800, when: 'end' }, { kind: 'worth', min: 2200, when: 'any' }],
    maxRounds: 12, setup: { seed: 301, money: [2200, 300, 300], rules: { fastAuctions: true } }, opponents: [facile('prudente'), facile('prudente')],
    next: ['venti-2'], requires: ['alpi-5'],
  },
  {
    id: 'venti-2', chapter: 'venti', boardId: 'venti', order: 2, lesson: 'scambi',
    main: { kind: 'trades', min: 1 },
    optional: [{ kind: 'groups', count: 1, when: 'any' }, { kind: 'rentReceived', min: 200 }],
    maxRounds: 14,
    setup: { seed: 302, owned: { 've-saline-1': [0, 0], 've-saline-2': [0, 0], 've-casebianche-1': [0, 0], 've-saline-3': [1, 0], 've-casebianche-2': [1, 0] } },
    opponents: [normale('mercante')],
    next: ['venti-3a', 'venti-3b'], requires: ['venti-1'],
  },
  {
    id: 'venti-3a', chapter: 'venti', boardId: 'venti', order: 3, lesson: 'aste', branch: 'venti-3',
    main: { kind: 'auctionsWon', min: 2 },
    optional: [{ kind: 'cash', min: 600, when: 'end' }, { kind: 'worth', min: 2400, when: 'end' }],
    maxRounds: 14, setup: { seed: 303, money: [2400, 500, 500], rules: { secretAuctions: true } }, opponents: [facile('prudente'), normale('prudente')],
    next: ['venti-4'], requires: ['venti-2'],
  },
  {
    id: 'venti-3b', chapter: 'venti', boardId: 'venti', order: 3, lesson: 'scambi', branch: 'venti-3',
    main: { kind: 'groups', count: 1, when: 'any' },
    optional: [{ kind: 'trades', min: 1 }, { kind: 'project', projectId: 'venti-darsena', stage: 1 }],
    maxRounds: 16,
    setup: { seed: 304, owned: { 've-porticciolo-1': [0, 0], 've-porticciolo-2': [0, 0], 've-ulivi-1': [0, 0], 've-porticciolo-3': [1, 0], 've-ulivi-2': [1, 0], 've-ulivi-3': [1, 0] }, rules: { projects: true } },
    opponents: [normale('mercante'), facile()],
    next: ['venti-4'], requires: ['venti-2'],
  },
  {
    id: 'venti-4', chapter: 'venti', boardId: 'venti', order: 4, lesson: 'scambi',
    main: { kind: 'worth', min: 2300, when: 'any' },
    optional: [{ kind: 'chains', min: 1 }, { kind: 'auctionsWon', min: 1 }],
    maxRounds: 16, setup: { seed: 305, rules: { chains: true, events: true, fastAuctions: true } }, opponents: [normale('mercante'), facile('collezionista')],
    next: ['venti-5'], requires: ['venti-3a', 'venti-3b'],
  },
  {
    id: 'venti-5', chapter: 'venti', boardId: 'venti', order: 5, lesson: 'aste', finale: true,
    main: { kind: 'win' },
    optional: [{ kind: 'trades', min: 1 }, { kind: 'project', projectId: 'venti-faro', stage: 1 }],
    maxRounds: 18, setup: { seed: 306, rules: { projects: true, chains: true, events: true, fastAuctions: true } }, opponents: [facile('mercante'), normale('collezionista'), facile()],
    next: [], requires: ['venti-4'],
  },
];
