// Catalogo dei premi estetici della carriera: solo aspetto, nessun vantaggio in partita,
// niente acquisti. Gli id sono stabili (si salvano nel profilo): non rinominarli.
// Codex realizza modelli e schermata; i testi visibili stanno nelle traduzioni (cosmetic.<id>).

export type CosmeticKind = 'abito' | 'accessorio' | 'distintivo' | 'trofeo';

export interface Cosmetic {
  id: string;
  kind: CosmeticKind;
  // come si ottiene: livello raggiunto, missioni settimanali, settimane complete o partite su una mappa
  rule: { by: 'level'; level: number } | { by: 'missions'; count: number } | { by: 'fullWeeks'; count: number } | { by: 'mapGames'; games: number };
}

export const COSMETICS: readonly Cosmetic[] = [
  // accessori e abiti: per livello
  { id: 'acc-cappello-paglia', kind: 'accessorio', rule: { by: 'level', level: 2 } },
  { id: 'abito-elegante', kind: 'abito', rule: { by: 'level', level: 3 } },
  { id: 'acc-sciarpa', kind: 'accessorio', rule: { by: 'level', level: 5 } },
  { id: 'abito-marinaio', kind: 'abito', rule: { by: 'level', level: 6 } },
  { id: 'acc-occhiali-sole', kind: 'accessorio', rule: { by: 'level', level: 8 } },
  { id: 'abito-alpino', kind: 'abito', rule: { by: 'level', level: 9 } },
  { id: 'acc-ombrello', kind: 'accessorio', rule: { by: 'level', level: 11 } },
  { id: 'abito-festa', kind: 'abito', rule: { by: 'level', level: 12 } },
  { id: 'abito-oro', kind: 'abito', rule: { by: 'level', level: 20 } },
  { id: 'acc-corona', kind: 'accessorio', rule: { by: 'level', level: 25 } },
  // trofei
  { id: 'trofeo-livello-10', kind: 'trofeo', rule: { by: 'level', level: 10 } },
  { id: 'trofeo-livello-30', kind: 'trofeo', rule: { by: 'level', level: 30 } },
  { id: 'trofeo-settimana-1', kind: 'trofeo', rule: { by: 'fullWeeks', count: 1 } },
  { id: 'trofeo-settimana-5', kind: 'trofeo', rule: { by: 'fullWeeks', count: 5 } },
  // distintivi
  { id: 'distintivo-missioni-3', kind: 'distintivo', rule: { by: 'missions', count: 3 } },
  { id: 'distintivo-missioni-10', kind: 'distintivo', rule: { by: 'missions', count: 10 } },
  { id: 'distintivo-missioni-30', kind: 'distintivo', rule: { by: 'missions', count: 30 } },
];

// Distintivo di una mappa: per qualunque tabellone (anche fatto con l'editor), dopo
// MAP_BADGE_GAMES partite concluse lì. L'id è "distintivo-mappa-<boardId>".
export const MAP_BADGE_GAMES = 10;
export const MAP_BADGE_PREFIX = 'distintivo-mappa-';

export function mapBadgeId(boardId: string): string {
  return `${MAP_BADGE_PREFIX}${boardId}`;
}

// Tipo di un premio a partire dall'id (anche per i distintivi di mappa). null se sconosciuto.
export function cosmeticKind(id: string): CosmeticKind | null {
  if (id.startsWith(MAP_BADGE_PREFIX) && id.length > MAP_BADGE_PREFIX.length) return 'distintivo';
  return COSMETICS.find((c) => c.id === id)?.kind ?? null;
}

// Tutti i premi che spettano con questi numeri (l'ordine è quello del catalogo, poi le mappe).
export function earnedCosmetics(level: number, missions: number, fullWeeks: number, mapGames: Record<string, number>): string[] {
  const out = COSMETICS.filter((c) => {
    switch (c.rule.by) {
      case 'level':
        return level >= c.rule.level;
      case 'missions':
        return missions >= c.rule.count;
      case 'fullWeeks':
        return fullWeeks >= c.rule.count;
      default:
        return false;
    }
  }).map((c) => c.id);
  for (const [board, games] of Object.entries(mapGames).sort(([a], [b]) => a.localeCompare(b))) {
    if (games >= MAP_BADGE_GAMES) out.push(mapBadgeId(board));
  }
  return out;
}
