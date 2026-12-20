// Impostazioni di comodità: lingua, dimensione del testo, movimento e volumi. Si salvano nel browser
// e si applicano subito, sia nella schermata iniziale sia in partita.
import { KEYS, readPref, writePref } from './prefs';
import { detectLang, LANGS, setLang, type Lang } from '../i18n';
import { currentBoard } from '../data';
import { QUALITIES, type Quality } from './quality';
import { BACKGROUNDS, DEFAULT_BACKGROUND, type BackgroundId } from './setupBackground';
export { motionReduced } from './motion';

export const TEXT_SIZES = [
  { id: 'normale', scale: 1 },
  { id: 'grande', scale: 1.125 },
  { id: 'enorme', scale: 1.25 },
] as const;
export type TextSize = (typeof TEXT_SIZES)[number]['id'];

export const MOTIONS = [{ id: 'sistema' }, { id: 'ridotto' }, { id: 'pieno' }] as const;
export type Motion = (typeof MOTIONS)[number]['id'];

// 'auto': la lingua del browser
export type LangChoice = 'auto' | Lang;

export interface Settings {
  lang: LangChoice;
  quality: Quality;
  text: TextSize;
  motion: Motion;
  // da 0 a 100
  sfxVolume: number;
  musicVolume: number;
  // sfondo animato della schermata iniziale
  background: BackgroundId;
  // avvisi di pericolo durante la partita (un avversario sta per chiudere un quartiere, affitti alti)
  alerts: 'on' | 'off';
  // simboli sui quartieri, per chi non distingue bene i colori
  symbols: 'on' | 'off';
  // il cronista commenta i momenti importanti
  commentator: 'on' | 'off';
  // "Passa il dispositivo a…" tra un turno e l'altro quando giocano più persone
  handoff: 'on' | 'off';
}

export const DEFAULT_SETTINGS: Settings = { lang: 'auto', quality: 'auto', text: 'normale', motion: 'sistema', sfxVolume: 100, musicVolume: 100, background: DEFAULT_BACKGROUND, alerts: 'on', symbols: 'off', commentator: 'on', handoff: 'on' };

function volume(v: unknown, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback;
}

// Legge le impostazioni, scartando i valori sconosciuti.
export function parseSettings(raw: string | null): Settings {
  try {
    const o = JSON.parse(raw ?? '{}') ?? {};
    return {
      lang: LANGS.find((l) => l.id === o.lang)?.id ?? 'auto',
      quality: QUALITIES.find((q) => q.id === o.quality)?.id ?? DEFAULT_SETTINGS.quality,
      text: TEXT_SIZES.find((x) => x.id === o.text)?.id ?? DEFAULT_SETTINGS.text,
      motion: MOTIONS.find((m) => m.id === o.motion)?.id ?? DEFAULT_SETTINGS.motion,
      sfxVolume: volume(o.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      musicVolume: volume(o.musicVolume, DEFAULT_SETTINGS.musicVolume),
      background: BACKGROUNDS.find((b) => b === o.background) ?? DEFAULT_BACKGROUND,
      alerts: o.alerts === 'off' ? 'off' : 'on',
      symbols: o.symbols === 'on' ? 'on' : 'off',
      commentator: o.commentator === 'off' ? 'off' : 'on',
      handoff: o.handoff === 'off' ? 'off' : 'on',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function loadSettings(): Settings {
  const settings=parseSettings(readPref(KEYS.settings));
  if(currentBoard()==='lago' && readPref(KEYS.lakeUltra)==='1')settings.quality='ultra';
  return settings;
}

export function saveSettings(s: Settings): void {
  if(currentBoard()==='lago')writePref(KEYS.lakeUltra,s.quality==='ultra'?'1':'0');
  const quality=s.quality==='ultra'?parseSettings(readPref(KEYS.settings)).quality:s.quality;
  writePref(KEYS.settings, JSON.stringify({...s,quality}));
}

export function resolveLang(choice: LangChoice, languages: readonly string[] = navigator.languages ?? [navigator.language]): Lang {
  return choice === 'auto' ? detectLang(languages) : choice;
}

// Lingua, testo e movimento passano per attributi della pagina (li legge il CSS); i volumi li applica chi chiama.
export function applySettings(s: Settings): void {
  const root = document.documentElement;
  root.dataset.text = s.text;
  root.dataset.motion = s.motion;
  root.dataset.symbols = s.symbols;
  setLang(resolveLang(s.lang));
}

// Chi vuole sapere che la lingua è cambiata (per ridisegnare la pagina) ascolta questo evento.
export const LANG_EVENT = 'sdrogopoli-lingua';

export function openSettings(onChange: (s: Settings) => void): void {
  void import('./options').then(menu => menu.openSettings(onChange));
}
