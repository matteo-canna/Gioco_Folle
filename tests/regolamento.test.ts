// Controllo del regolamento completo (A1):
// ogni regola facoltativa definita in GameRules (src/engine/state.ts) deve avere una sezione
// dedicata e non vuota in docs/regolamento.md, con i numeri chiave coerenti con il codice.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BANKER_TIP, LOAN_INSTALLMENT, LOAN_MAX, MAX_PLAYERS, MIN_BID, SEAT_BONUS, SECRET_GOAL_BONUS, WEALTH_TAX_EVERY } from '../src/engine';

function extractOptionalGameRules(stateSource: string): string[] {
  const match = stateSource.match(/export interface GameRules \{([\s\S]*?)\n\}/);
  if (!match) throw new Error('Impossibile trovare export interface GameRules in src/engine/state.ts');
  const body = match[1];
  const keys: string[] = [];
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//')) continue;
    const prop = trimmed.match(/^([a-zA-Z0-9_]+)\?:/);
    if (prop) keys.push(prop[1]);
  }
  return keys;
}

describe('regolamento completo (A1)', () => {
  const stateSource = readFileSync(resolve('src/engine/state.ts'), 'utf8');
  const doc = readFileSync(resolve('docs/regolamento.md'), 'utf8');
  const optionalRules = extractOptionalGameRules(stateSource);

  it('trova tutte le regole facoltative in GameRules', () => {
    expect(optionalRules.length).toBeGreaterThanOrEqual(20);
    for (const expected of [
      'sprintDie',
      'loans',
      'heroes',
      'secretAuctions',
      'fastAuctions',
      'wealthTax',
      'mortgageChoice',
      'secretGoals',
      'bankerRole',
      'buildCards',
      'bigDeck',
      'projects',
      'chains',
    ]) {
      expect(optionalRules, expected).toContain(expected);
    }
  });

  it('ogni regola facoltativa di GameRules ha una sezione dedicata con spiegazione ed esempio', () => {
    const missing: string[] = [];
    for (const rule of optionalRules) {
      const marker = `<!-- rule:${rule} -->`;
      const idx = doc.indexOf(marker);
      if (idx < 0) {
        missing.push(rule);
        continue;
      }
      // Prima del marcatore deve esserci un titolo ### nella sezione
      const before = doc.slice(Math.max(0, idx - 120), idx);
      expect(before, `titolo mancante prima di ${marker}`).toMatch(/###\s+\S+/);
      // Dopo il marcatore fino al prossimo titolo deve esserci testo sostanzioso
      const after = doc.slice(idx + marker.length);
      const nextHeading = after.search(/\n##/);
      const section = (nextHeading >= 0 ? after.slice(0, nextHeading) : after).trim();
      expect(section.length, `sezione troppo corta per ${rule}`).toBeGreaterThan(100);
    }
    expect(missing, `Regole facoltative mancanti in docs/regolamento.md: ${missing.join(', ')}`).toEqual([]);
  });

  it('riporta correttamente i numeri chiave dal codice e i nomi aggiornati dei tabelloni', () => {
    expect(doc).toContain(`2 a ${MAX_PLAYERS}`);
    expect(doc).toContain(`+${SEAT_BONUS} Ƒ`);
    expect(doc).toContain(`${MIN_BID} Ƒ`);
    expect(doc).toContain(`${LOAN_MAX} Ƒ`);
    expect(doc).toContain(`${LOAN_INSTALLMENT} Ƒ`);
    expect(doc).toContain(`Ogni **${WEALTH_TAX_EVERY} giri**`);
    expect(doc).toContain(`${SECRET_GOAL_BONUS} Ƒ`);
    expect(doc).toContain(`${BANKER_TIP} Ƒ`);
    expect(doc).toContain("Lago dell'Imbarcadero");
    expect(doc).toContain('Passo Alpino');
    expect(doc).toContain('Isola dei Venti');
  });
});
