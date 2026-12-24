import type { CastDef } from './act';
import { capitano } from './capitano';
import { dottoressa } from './dottoressa';
import { ladro } from './ladro';
import { muratore } from './muratore';

// Personaggi già rifatti a partire dai disegni. Gli altri usano ancora puppet.ts.
export const CAST: Record<string, CastDef> = { dottoressa, capitano, muratore, ladro };
