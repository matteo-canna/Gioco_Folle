import {audio} from './audio';
import { toolIcon } from './mapTools';
// Impostazioni di comodità: lingua, dimensione del testo, movimento e volumi. Si salvano nel browser
// e si applicano subito, sia nella schermata iniziale sia in partita.
import { KEYS, readPref, writePref } from './prefs';
import { loadLang, detectLang, getLang, LANGS, setLang, t, type Lang, type MsgKey } from '../i18n';
import { currentBoard } from '../data';
import { QUALITIES, type Quality } from './quality';
import { DESKTOP } from './platform';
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

function radios(name: string, items: readonly { id: string; label: string }[], value: string): string {
  return items
    .map((i) => `<label class="check"><input type="radio" name="${name}" value="${i.id}" ${i.id === value ? 'checked' : ''}> ${i.label}</label>`)
    .join('');
}

// Ciclo 3 (L6): vibrazioni, solo dove il dispositivo sa vibrare. La scelta la tiene src/ui/haptics.ts
// (chiave sdrogopoli-vibrazioni, accese sui telefoni e spente sui computer finché non si sceglie).
function hapticsHtml(): string {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return '';
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('sdrogopoli-vibrazioni');
  } catch {
    /* archiviazione non disponibile */
  }
  const on = saved === null ? !!window.matchMedia?.('(pointer: coarse)').matches && window.matchMedia('(max-width: 1100px)').matches : saved === '1';
  return `<fieldset><legend>${t('settings.haptics')}</legend>
      <label class="check"><input type="checkbox" name="haptics" data-haptics ${on ? 'checked' : ''}> ${t('settings.haptics')}</label>
      <p class="hint">${t('settings.hapticsHelp')}</p></fieldset>`;
}

function dialogHtml(s: Settings): string {
  const langs = [{ id: 'auto', label: t('settings.langAuto') }, ...LANGS];
  return `
    <h2 id="settings-title">${toolIcon('settings')} ${t('settings.title')}</h2>
    <nav>${(["quality","volumes","lang","motion"] as const).map(k=>`<button type="button" data-jump="${k}">${t(`settings.${k}`)}</button>`).join("")}</nav>
    <form data-settings>
      <fieldset><legend>${t('settings.lang')}</legend>${radios('lang', langs, s.lang)}</fieldset>
      <fieldset><legend>${t('settings.text')}</legend>${radios('text', TEXT_SIZES.map((x) => ({ id: x.id, label: t(`settings.text.${x.id}` as MsgKey) })), s.text)}</fieldset>
      <fieldset><legend>${t('settings.motion')}</legend>${radios('motion', MOTIONS.map((x) => ({ id: x.id, label: t(`settings.motion.${x.id}` as MsgKey) })), s.motion)}
        <p class="hint">${t('settings.motionHint')}</p></fieldset>
      <fieldset><legend>${t('settings.alerts')}</legend>${radios('alerts', [{ id: 'on', label: t('settings.alerts.on') }, { id: 'off', label: t('settings.alerts.off') }], s.alerts)}
        <p class="hint">${t('settings.alertsHint')}</p></fieldset>
      <fieldset><legend>${t('settings.commentator')}</legend>${radios('commentator', [{ id: 'on', label: t('settings.commentator.on') }, { id: 'off', label: t('settings.commentator.off') }], s.commentator)}
        <p class="hint">${t('settings.commentatorHint')}</p></fieldset>
      ${hapticsHtml()}
      <fieldset><legend>${t('settings.handoff')}</legend>${radios('handoff', [{ id: 'on', label: t('settings.commentator.on') }, { id: 'off', label: t('settings.commentator.off') }], s.handoff)}
        <p class="hint">${t('settings.handoffHint')}</p></fieldset>
      <fieldset><legend>${t('settings.colorblind')}</legend>${radios('symbols', [{ id: 'on', label: t('settings.colorblind.on') }, { id: 'off', label: t('settings.colorblind.off') }], s.symbols)}
        <p class="hint">${t('settings.colorblindHint')}</p></fieldset>
      <fieldset><legend>${t('settings.background')}</legend>${radios('background', BACKGROUNDS.map((b) => ({ id: b, label: t(`settings.background.${b}` as MsgKey) })), s.background)}</fieldset>
      <fieldset><legend>${t('settings.quality')}</legend>${radios(
        'quality',
        QUALITIES.filter(q=>q.id!=='ultra'||currentBoard()==='lago').map((q) => ({ id: q.id, label: q.id==='ultra'?'Ultra':t(`settings.quality.${q.id}` as MsgKey) })),
        s.quality==='ultra' && currentBoard()!=='lago'?'auto':s.quality,
      )}
        <p class="hint" data-quality-hint>${t('settings.qualityHint')}</p></fieldset>
      <fieldset><legend>${t('settings.volumes')}</legend>
        <label class="range">${toolIcon('sound')} ${t('tools.sfxShort')} <input type="range" name="sfxVolume" min="0" max="100" step="5" value="${s.sfxVolume}"><output>${s.sfxVolume}%</output></label>
        <label>${t('tools.music')} <select name="track"><option value="passion">La Passion · Tanzen Vision</option><option value="classic" ${audio.passion?'':'selected'}>Gioco Folle! · Original</option></select></label>
        <label class="range">${toolIcon('music')} ${t('tools.music')} <input type="range" name="musicVolume" min="0" max="100" step="5" value="${s.musicVolume}"><output>${s.musicVolume}%</output></label>
      </fieldset>
      ${DESKTOP ? '<fieldset data-app-update></fieldset>' : ''}
    </form>
    <form method="dialog"><button class="primary">${t('btn.done')}</button></form>`;
}

// Chi vuole sapere che la lingua è cambiata (per ridisegnare la pagina) ascolta questo evento.
export const LANG_EVENT = 'sdrogopoli-lingua';

// Finestra delle impostazioni. Ogni modifica si salva e si applica subito (onChange).
export function openSettings(onChange: (s: Settings) => void): void {
  void import("./styles/options.css");
  document.querySelector('.settings-dialog')?.remove();
  const back = document.activeElement as HTMLElement | null;
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog';
  dialog.onclick=e=>{const key=(e.target as HTMLElement).dataset.jump;if(key)dialog.querySelector<HTMLInputElement>(`[name="${key==="volumes"?"sfxVolume":key}"]`)?.closest("fieldset")?.scrollIntoView({block:"start"});};
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.innerHTML = dialogHtml(loadSettings());
  document.body.append(dialog);
  // solo nell'app per Mac: riquadro "Aggiorna l'app" (pezzo a parte)
  const mountUpdate = () => {
    const box = dialog.querySelector<HTMLElement>('[data-app-update]');
    if (box) void import('./desktopUpdate').then((m) => m.mountUpdatePanel(box));
  };
  if (DESKTOP) mountUpdate();
  let revision=0;
  dialog.addEventListener('input', async (e) => {
    const form = dialog.querySelector<HTMLFormElement>('[data-settings]')!;
    const next = parseSettings(JSON.stringify(Object.fromEntries(new FormData(form))));
    const input = e.target as HTMLInputElement;
    if(input.name==='track'){audio.choose(input.value==='passion');return;}
    if (input.matches('[data-haptics]')) {
      const on = input.checked;
      void import('./haptics').then((m) => m.sharedHaptics().setEnabled(on));
      return;
    }
    if (input.type === 'range') input.nextElementSibling!.textContent = `${input.value}%`;
    const before = getLang();
    const seq=++revision;
    if(resolveLang(next.lang)!==before){
      try { await loadLang(resolveLang(next.lang)); }
      catch { if(seq===revision)dialog.innerHTML=dialogHtml(loadSettings()); return; }
      if(seq!==revision)return;
    }
    saveSettings(next);
    applySettings(next);
    onChange(next);
    if (getLang() !== before) {
      // la finestra si riscrive nella lingua nuova, con il focus sulla stessa scelta
      dialog.innerHTML = dialogHtml(next);
      if (DESKTOP) mountUpdate();
      dialog.querySelector<HTMLInputElement>(`input[name="lang"][value="${next.lang}"]`)?.focus();
      window.dispatchEvent(new Event(LANG_EVENT));
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    // dopo un cambio di lingua la pagina è stata ridisegnata: il focus va al pulsante delle impostazioni
    (back?.isConnected ? back : document.querySelector<HTMLElement>('[data-settings], [data-action="settings"]'))?.focus();
  });
  dialog.showModal();
}
