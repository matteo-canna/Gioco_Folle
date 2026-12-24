import type { CastDef } from './act';
import { affarista } from './affarista';
import { atleta } from './atleta';
import { aviatore } from './aviatore';
import { banchiere } from './banchiere';
import { capitano } from './capitano';
import { chef } from './chef';
import { detective } from './detective';
import { dottoressa } from './dottoressa';
import { giardiniere } from './giardiniere';
import { giornalista } from './giornalista';
import { ladro } from './ladro';
import { mago } from './mago';
import { muratore } from './muratore';
import { pasticcera } from './pasticcera';
import { pilota } from './pilota';
import { poliziotto } from './poliziotto';
import { pompiere } from './pompiere';
import { postino } from './postino';
import { signora } from './signora';
import { sindaco } from './sindaco';

// I venti personaggi, ciascuno modellato sul proprio disegno.
export const CAST: Record<string, CastDef> = {
  affarista, atleta, aviatore, banchiere, capitano, chef, detective, dottoressa, giardiniere, giornalista,
  ladro, mago, muratore, pasticcera, pilota, poliziotto, pompiere, postino, signora, sindaco,
};
