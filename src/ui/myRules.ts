// Regole della casa salvate con un nome ("le regole di casa mia"): compaiono tra i tipi di partita
// e si scelgono con un tocco. Si salvano i valori del riquadro "Regole della casa" così come sono.
import { readPref, writePref } from './prefs';

export const MY_RULES_KEY = 'sdrogopoli-regole-salvate';
export const MAX_MY_RULES = 6;
export const MY_RULES_NAME_MAX = 30;

export interface MyRules {
  name: string;
  // nome del campo → valore (le caselle da spuntare sono true/false)
  fields: Record<string, string | boolean>;
}

const FIELD_NAME = /^[a-zA-Z]{1,24}$/;

export function parseMyRules(raw: string | null): MyRules[] {
  try {
    const list = JSON.parse(raw ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((r) => r && typeof r.name === 'string' && r.name.trim() && r.fields && typeof r.fields === 'object')
      .slice(0, MAX_MY_RULES)
      .map((r) => ({
        name: String(r.name).trim().slice(0, MY_RULES_NAME_MAX),
        fields: Object.fromEntries(
          Object.entries(r.fields as Record<string, unknown>)
            .filter(([k, v]) => FIELD_NAME.test(k) && (typeof v === 'boolean' || (typeof v === 'string' && v.length <= 40)))
            .map(([k, v]) => [k, v as string | boolean]),
        ),
      }));
  } catch {
    return [];
  }
}

export function loadMyRules(): MyRules[] {
  return parseMyRules(readPref(MY_RULES_KEY));
}

export function saveMyRules(list: MyRules[]): void {
  writePref(MY_RULES_KEY, JSON.stringify(list.slice(0, MAX_MY_RULES)));
}

// Aggiunge (o sostituisce, se il nome c'è già) un gruppo di regole. null se la lista è piena.
export function addMyRules(list: MyRules[], name: string, fields: MyRules['fields']): MyRules[] | null {
  const clean = name.trim().slice(0, MY_RULES_NAME_MAX);
  if (!clean) return null;
  const same = list.findIndex((r) => r.name.toLowerCase() === clean.toLowerCase());
  if (same >= 0) return list.map((r, i) => (i === same ? { name: clean, fields: { ...fields } } : r));
  if (list.length >= MAX_MY_RULES) return null;
  return [...list, { name: clean, fields: { ...fields } }];
}

export function removeMyRules(list: MyRules[], index: number): MyRules[] {
  return list.filter((_, i) => i !== index);
}
