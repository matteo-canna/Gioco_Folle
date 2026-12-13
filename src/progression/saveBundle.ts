// Dati del ciclo 2 nell'archivio del browser e file di profilo esteso con anteprima dell'import (C12).
// Usa le regole di safeStore.ts (copia precedente, recupero, versioni future non toccate).
import type { CampaignProgress, ChallengeProgress, ImportSummary, LoadResult, SaveCode, SaveResult, SpecProgress } from '../contracts/cycle2';
import { CYCLE2_DATA_VERSION } from '../contracts/cycle2';
import { emptyCampaign, mergeCampaign, parseCampaign } from './campaign';
import { emptyChallenges, mergeChallenges, parseChallenges } from './challenges';
import { emptySpecs, mergeSpecs, parseSpecs } from './specializations';
import { CYCLE2_KEYS, dataVersion, get, safeRead, safeWrite, tryParse, type StorageLike } from './safeStore';

// ---------- dati del ciclo 2 ----------

export const loadCampaign = (store: StorageLike | null | undefined): LoadResult<CampaignProgress> =>
  safeRead(store, CYCLE2_KEYS.campaign, { parse: (r) => parseCampaign(r), maxVersion: CYCLE2_DATA_VERSION });
export const loadSpecs = (store: StorageLike | null | undefined): LoadResult<SpecProgress> =>
  safeRead(store, CYCLE2_KEYS.specs, { parse: (r) => parseSpecs(r), maxVersion: CYCLE2_DATA_VERSION });
export const loadChallenges = (store: StorageLike | null | undefined): LoadResult<ChallengeProgress> =>
  safeRead(store, CYCLE2_KEYS.challenges, { parse: (r) => parseChallenges(r), maxVersion: CYCLE2_DATA_VERSION });

export const saveCampaign = (store: StorageLike | null | undefined, p: CampaignProgress): SaveResult =>
  safeWrite(store, CYCLE2_KEYS.campaign, JSON.stringify(p), { maxVersion: CYCLE2_DATA_VERSION });
export const saveSpecs = (store: StorageLike | null | undefined, p: SpecProgress): SaveResult =>
  safeWrite(store, CYCLE2_KEYS.specs, JSON.stringify(p), { maxVersion: CYCLE2_DATA_VERSION });
export const saveChallenges = (store: StorageLike | null | undefined, p: ChallengeProgress): SaveResult =>
  safeWrite(store, CYCLE2_KEYS.challenges, JSON.stringify(p), { maxVersion: CYCLE2_DATA_VERSION });

// ---------- esportare e importare ----------

// File di profilo esteso: stesso "kind" e campo "progress" di prima (le versioni vecchie del gioco
// lo leggono ancora e ignorano il resto), più campagna, specializzazioni e sfide.
export const BUNDLE_VERSION = 2;

export interface SaveBundle<P> {
  progress: P;
  campaign: CampaignProgress;
  specs: SpecProgress;
  challenges: ChallengeProgress;
}

export interface ProgressOps<P> {
  // lettura tollerante del profilo (prefs.parseProgress), dal testo JSON
  parse: (raw: string) => P;
  // unione (profile.mergeProgress)
  merge: (mine: P, other: P) => P;
  // numeri per l'anteprima
  count: (p: P) => { games: number; unlocked: string[]; title: string };
}

export function bundleFile<P>(b: SaveBundle<P>, now = new Date()): Record<string, unknown> {
  return { kind: 'sdrogopoli-profilo', version: BUNDLE_VERSION, progress: b.progress, campaign: b.campaign, specs: b.specs, challenges: b.challenges, exported: now.toISOString() };
}

// Impronta di un profilo (FNV-1a sul JSON canonico, campi in ordine): stessa partita = stessa impronta.
export function fingerprint(value: unknown): string {
  const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v);
  const text = JSON.stringify(canon(value));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0') + '-' + text.length.toString(36);
}

export interface ImportPreview<P> {
  summary: ImportSummary;
  // il risultato da salvare se si conferma (null se non c'è niente da fare o il file non va)
  merged: SaveBundle<P> | null;
  fingerprint: string | null;
}

const MAX_IMPORTED = 50;

// Anteprima di un import: cosa entra, quali conflitti e come si risolvono. Non scrive niente.
// `imported` = impronte già importate su questo dispositivo: lo stesso file una seconda volta non
// somma di nuovo le partite del profilo (che si sommano per contatori, vedi profile.mergeProgress).
export function previewImport<P>(mine: SaveBundle<P>, text: string, ops: ProgressOps<P>, imported: readonly string[] = []): ImportPreview<P> {
  const none = (code: SaveCode): ImportPreview<P> => ({ summary: { code, adds: {}, conflicts: [] }, merged: null, fingerprint: null });
  const p = tryParse(text);
  if (!p.ok || !p.value || typeof p.value !== 'object') return none('invalid');
  const o = p.value as Record<string, unknown>;
  if (o.kind !== 'sdrogopoli-profilo' || !o.progress || typeof o.progress !== 'object') return none('invalid');
  if (dataVersion(o) > BUNDLE_VERSION) return none('future');
  for (const k of ['campaign', 'specs', 'challenges'] as const) if (o[k] !== undefined && dataVersion(o[k]) > CYCLE2_DATA_VERSION) return none('future');
  const theirs: SaveBundle<P> = {
    progress: ops.parse(JSON.stringify(o.progress)),
    campaign: o.campaign !== undefined ? parseCampaign(o.campaign) : emptyCampaign(),
    specs: o.specs !== undefined ? parseSpecs(o.specs) : emptySpecs(),
    challenges: o.challenges !== undefined ? parseChallenges(o.challenges) : emptyChallenges(),
  };
  const print = fingerprint(o.progress);
  // lo stesso profilo di questo dispositivo, o un file già importato: il profilo non si somma
  const sameProgress = imported.includes(print) || fingerprint(JSON.parse(JSON.stringify(mine.progress))) === fingerprint(JSON.parse(JSON.stringify(theirs.progress)));
  const merged: SaveBundle<P> = {
    progress: sameProgress ? mine.progress : ops.merge(mine.progress, theirs.progress),
    campaign: mergeCampaign(mine.campaign, theirs.campaign),
    specs: mergeSpecs(mine.specs, theirs.specs),
    challenges: mergeChallenges(mine.challenges, theirs.challenges),
  };
  const adds: Record<string, number> = {};
  const conflicts: ImportSummary['conflicts'] = [];
  const a = ops.count(mine.progress);
  const b = ops.count(theirs.progress);
  if (!sameProgress && b.games) adds.games = b.games;
  const newAch = b.unlocked.filter((id) => !a.unlocked.includes(id)).length;
  if (!sameProgress && newAch) adds.achievements = newAch;
  if (a.title && b.title && a.title !== b.title) conflicts.push({ key: 'profile', item: 'title', resolution: 'keepMine' });
  let stages = 0;
  for (const [id, rb] of Object.entries(theirs.campaign.stages)) {
    const ra = mine.campaign.stages[id];
    if (!ra) stages++;
    else if (ra.best !== rb.best || ra.optional[0] !== rb.optional[0] || ra.optional[1] !== rb.optional[1]) conflicts.push({ key: 'campaign', item: id, resolution: 'merge' });
  }
  if (stages) adds.stages = stages;
  if (mine.campaign.current && theirs.campaign.current && mine.campaign.current.stageId !== theirs.campaign.current.stageId) conflicts.push({ key: 'campaign', item: 'current', resolution: 'keepMine' });
  const specGames = Object.keys(theirs.specs.games).filter((k) => !(k in mine.specs.games)).length;
  if (specGames) adds.specGames = specGames;
  const knownAttempts = new Set(mine.challenges.attempts.map((x) => x.gameKey));
  const attempts = theirs.challenges.attempts.filter((x) => !knownAttempts.has(x.gameKey)).length;
  if (attempts) adds.attempts = attempts;
  for (const [k, v] of Object.entries(theirs.challenges.best)) {
    const m = mine.challenges.best[k];
    if (m && m.score !== v.score) conflicts.push({ key: 'challenges', item: k, resolution: v.score > m.score ? 'takeTheirs' : 'keepMine' });
  }
  const changed = JSON.stringify(merged) !== JSON.stringify(mine);
  return { summary: { code: changed ? 'ok' : 'unchanged', adds, conflicts }, merged: changed ? merged : null, fingerprint: print };
}

// Scrive un import confermato: ogni parte con la sua copia precedente. Se una scrittura fallisce
// le parti già scritte restano valide (ognuna è un'unione che non perde dati) e si riporta il codice.
export function applyImport<P>(store: StorageLike | null | undefined, preview: ImportPreview<P>, progressKey: string, imported: readonly string[] = []): SaveResult[] {
  if (!preview.merged) return [{ code: preview.summary.code, key: progressKey, bytes: 0 }];
  const m = preview.merged;
  const out = [
    safeWrite(store, progressKey, JSON.stringify(m.progress)),
    saveCampaign(store, m.campaign),
    saveSpecs(store, m.specs),
    saveChallenges(store, m.challenges),
  ];
  if (preview.fingerprint && out.every((r) => r.code === 'ok' || r.code === 'unchanged')) {
    const list = [...imported.filter((x) => x !== preview.fingerprint), preview.fingerprint].slice(-MAX_IMPORTED);
    out.push(safeWrite(store, CYCLE2_KEYS.imported, JSON.stringify(list)));
  }
  return out;
}

export function loadImported(store: StorageLike | null | undefined): string[] {
  if (!store) return [];
  const p = tryParse(get(store, CYCLE2_KEYS.imported));
  return p.ok && Array.isArray(p.value) ? p.value.filter((x): x is string => typeof x === 'string') : [];
}
