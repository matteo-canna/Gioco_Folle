// Controlli dei dati di progetti e catene sui tabelloni veri (riferimenti a quartieri e carte).
import { boardChoice } from '../data/boards';
import { CHAINS } from './chains';
import { PROJECTS } from './projects';

function groupsOf(boardId: string): Set<string> {
  return new Set(boardChoice(boardId).data.groups.map((g) => g.id));
}

export function validateProjects(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const p of PROJECTS) {
    if (ids.has(p.id)) errors.push(`${p.id}: id duplicato`);
    ids.add(p.id);
    const groups = groupsOf(p.boardId);
    if (p.requiresGroup && !groups.has(p.requiresGroup)) errors.push(`${p.id}: quartiere ${p.requiresGroup} assente`);
    for (const ph of p.phases) {
      if (ph.target <= 0) errors.push(`${p.id}: obiettivo non positivo`);
      if (ph.benefit.kind === 'rentBonus' && !groups.has(ph.benefit.group)) errors.push(`${p.id}: quartiere ${ph.benefit.group} assente`);
    }
    if (p.minContribution > p.maxPerTurn) errors.push(`${p.id}: minimo oltre il massimo`);
  }
  return errors;
}

export function validateChains(): string[] {
  const errors: string[] = [];
  for (const c of CHAINS) {
    const data = boardChoice(c.boardId).data;
    const groups = new Set(data.groups.map((g) => g.id));
    if (c.trigger.kind === 'card' && !(data.cards ?? []).some((card) => card.id === (c.trigger as { cardId: string }).cardId)) errors.push(`${c.id}: carta assente`);
    if (c.options[0].id === c.options[1].id) errors.push(`${c.id}: opzioni uguali`);
    for (const o of c.options) if (o.later.ifOwnsGroupStreet && !groups.has(o.later.ifOwnsGroupStreet)) errors.push(`${c.id}: quartiere assente`);
    const fb = c.options.find((o) => o.id === c.fallback);
    if (!fb || fb.now < 0) errors.push(`${c.id}: ripiego non sostenibile`);
  }
  return errors;
}
