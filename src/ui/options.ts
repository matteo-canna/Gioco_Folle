import {lakeControls} from './lakeControls';
import {changeLake,type LakeKey} from './lakePrefs';
import './styles/options.css';
import {audio} from './audio';
import {toolIcon} from './mapTools';
import {loadLang,getLang,LANGS,t,type MsgKey} from '../i18n';
import {currentBoard} from '../data';
import {QUALITIES} from './quality';
import {DESKTOP} from './platform';
import {BACKGROUNDS} from './setupBackground';
import {type Settings,TEXT_SIZES,MOTIONS,LANG_EVENT,loadSettings,saveSettings,parseSettings,applySettings,resolveLang} from './settings';

const categories = [
  ['graphics','overview','Grafica','Graphics','Gráficos'],
  ['audio','music','Audio','Audio','Audio'],
  ['game','flag','Partita','Gameplay','Partida'],
  ['access','help','Accessibilità','Accessibility','Accesibilidad'],
  ['language','online','Lingua','Language','Idioma'],
  ['performance','career','Prestazioni','Performance','Rendimiento'],
  ['updates','save','Aggiornamenti','Updates','Actualizaciones'],
] as const;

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
  const groups = categories.filter(([id])=>id==='performance'?currentBoard()==='lago':id!=='updates'||DESKTOP);
  const titleIndex = {it:2,en:3,es:4} as const;
  const tabs=groups.map(group=>{
    const [id,icon]=group;
    return `<button type="button" role="tab" id="option-${id}" data-category="${id}" aria-controls="panel-${id}">
      ${toolIcon(icon)}<span>${group[titleIndex[getLang()]]}</span></button>`;
  });
  const panel=(id:string)=>`<section role="tabpanel" aria-labelledby="option-${id}" id="panel-${id}" hidden>`;
  return `
    <h2 id="settings-title">${toolIcon('settings')} ${t('settings.title')}</h2>
    <div role="tablist" aria-orientation="vertical" aria-labelledby="settings-title">${tabs.join('')}</div>
    <form data-settings>
      ${panel('graphics')}
      <fieldset><legend>${t('settings.quality')}</legend>${radios(
        'quality',
        QUALITIES.filter(q=>q.id!=='ultra'||currentBoard()==='lago').map((q) => ({ id: q.id, label: q.id==='ultra'?'Ultra':t(`settings.quality.${q.id}` as MsgKey) })),
        s.quality==='ultra' && currentBoard()!=='lago'?'auto':s.quality,
      )}
        <p class="hint" data-quality-hint>${t('settings.qualityHint')}</p></fieldset>
      <fieldset><legend>${t('settings.background')}</legend>${radios('background', BACKGROUNDS.map((b) => ({ id: b, label: t(`settings.background.${b}` as MsgKey) })), s.background)}</fieldset>
      </section>
      ${panel('audio')}
      <fieldset><legend>${t('settings.volumes')}</legend>
        <label class="range">${toolIcon('sound')} ${t('tools.sfxShort')} <input type="range" name="sfxVolume" min="0" max="100" step="5" value="${s.sfxVolume}"><output>${s.sfxVolume}%</output></label>
        <label>${t('tools.music')} <select name="track"><option value="passion">La Passion · Tanzen Vision</option><option value="classic" ${audio.passion?'':'selected'}>Gioco Folle! · Original</option></select></label>
        <label class="range">${toolIcon('music')} ${t('tools.music')} <input type="range" name="musicVolume" min="0" max="100" step="5" value="${s.musicVolume}"><output>${s.musicVolume}%</output></label>
      </fieldset>
      ${currentBoard()==='lago'?`<fieldset><legend>${t('settings.volumes')} · 3D</legend>${lakeControls(['ambient','characters'])}</fieldset>`:''}
      <fieldset><legend>${t('settings.commentator')}</legend>${radios('commentator', [{ id: 'on', label: t('settings.commentator.on') }, { id: 'off', label: t('settings.commentator.off') }], s.commentator)}
        <p class="hint">${t('settings.commentatorHint')}</p></fieldset>
      </section>
      ${panel('game')}
      <fieldset><legend>${t('settings.alerts')}</legend>${radios('alerts', [{ id: 'on', label: t('settings.alerts.on') }, { id: 'off', label: t('settings.alerts.off') }], s.alerts)}
        <p class="hint">${t('settings.alertsHint')}</p></fieldset>
      <fieldset><legend>${t('settings.handoff')}</legend>${radios('handoff', [{ id: 'on', label: t('settings.commentator.on') }, { id: 'off', label: t('settings.commentator.off') }], s.handoff)}
        <p class="hint">${t('settings.handoffHint')}</p></fieldset>
      ${hapticsHtml()}
      </section>
      ${panel('access')}
      <fieldset><legend>${t('settings.text')}</legend>${radios('text', TEXT_SIZES.map((x) => ({ id: x.id, label: t(`settings.text.${x.id}` as MsgKey) })), s.text)}</fieldset>
      <fieldset><legend>${t('settings.motion')}</legend>${radios('motion', MOTIONS.map((x) => ({ id: x.id, label: t(`settings.motion.${x.id}` as MsgKey) })), s.motion)}
        <p class="hint">${t('settings.motionHint')}</p></fieldset>
      <fieldset><legend>${t('settings.colorblind')}</legend>${radios('symbols', [{ id: 'on', label: t('settings.colorblind.on') }, { id: 'off', label: t('settings.colorblind.off') }], s.symbols)}
        <p class="hint">${t('settings.colorblindHint')}</p></fieldset>
      </section>
      ${panel('language')}
      <fieldset><legend>${t('settings.lang')}</legend>${radios('lang', langs, s.lang)}</fieldset>
      </section>
      ${currentBoard()==='lago'?panel('performance')+`
      <fieldset><legend>${tabs.length && groups.find(g=>g[0]==='performance')![titleIndex[getLang()]]} · 3D</legend>
        ${lakeControls(['fps','energy','counter','scale','shadows','water','trees'])}
      </fieldset>
      <fieldset><legend>HUD · ${t('settings.motion')}</legend>${lakeControls(['hud','immersive','camera','motion','tempo'])}</fieldset>
      </section>`:''}
      ${DESKTOP ? panel('updates')+'<fieldset data-app-update></fieldset></section>' : ''}
    </form>
    <form method="dialog"><button class="primary">${t('btn.done')}</button></form>`;
}

// Finestra delle impostazioni. Ogni modifica si salva e si applica subito (onChange).
export function openSettings(onChange: (s: Settings) => void): void {
  document.querySelector('.settings-dialog')?.remove();
  const back = document.activeElement as HTMLElement | null;
  const dialog = document.createElement('dialog');
  dialog.className = 'settings-dialog';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  let active='graphics';
  const tabs=()=>Array.from(dialog.querySelectorAll<HTMLButtonElement>('[role=tab]'));
  function select(id:string,focus=false){
    active=id;
    for(const tab of tabs()){
      const chosen=tab.dataset.category===id;
      tab.setAttribute('aria-selected',String(chosen));
      tab.tabIndex=chosen?0:-1;
      dialog.querySelector<HTMLElement>('#'+tab.getAttribute('aria-controls'))!.hidden=!chosen;
      if(chosen && focus)tab.focus();
    }
    dialog.querySelector('form[data-settings]')!.scrollTop=0;
  }
  dialog.onclick=e=>{
    const tab=(e.target as Element).closest<HTMLButtonElement>('[role=tab]');
    if(tab)select(tab.dataset.category!,true);
  };
  dialog.onkeydown=e=>{
    const list=tabs(),i=list.indexOf(e.target as HTMLButtonElement);
    if(i<0)return;
    const dest={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:list.length-1}[e.key];
    if(dest===undefined)return;
    e.preventDefault();
    select(list[(dest+list.length)%list.length].dataset.category!,true);
  };
  function render(settings:Settings){
    const meter=dialog.querySelector('.lake-fps');
    dialog.innerHTML=dialogHtml(settings);
    if(meter)dialog.querySelector('[data-quality-hint]')?.after(meter);
    select(active);
    if(DESKTOP)mountUpdate();
  }
  document.body.append(dialog);
  // solo nell'app per Mac: riquadro "Aggiorna l'app" (pezzo a parte)
  const mountUpdate = () => {
    const box = dialog.querySelector<HTMLElement>('[data-app-update]');
    if (box) void import('./desktopUpdate').then((m) => m.mountUpdatePanel(box));
  };
  render(loadSettings());
  let revision=0;
  dialog.addEventListener('input', async (e) => {
    const form = dialog.querySelector<HTMLFormElement>('[data-settings]')!;
    const next = parseSettings(JSON.stringify(Object.fromEntries(new FormData(form))));
    const input = e.target as HTMLInputElement;
    if(input.dataset.lake){
      changeLake(input.dataset.lake as LakeKey,input.type==='checkbox'?Number(input.checked):Number(input.value));
      if(input.type==='range')input.nextElementSibling!.textContent=input.value+'%';
      onChange(next);
      return;
    }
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
      catch { if(seq===revision)render(loadSettings()); return; }
      if(seq!==revision)return;
    }
    saveSettings(next);
    applySettings(next);
    onChange(next);
    if (getLang() !== before) {
      // la finestra si riscrive nella lingua nuova, con il focus sulla stessa scelta
      render(next);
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
