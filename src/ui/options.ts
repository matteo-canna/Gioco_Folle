import {lakeControls} from './lakeControls';
import {changeLake,type LakeKey} from './lakePrefs';
import './styles/options.css';
import {toolIcon} from './mapTools';
import {loadLang,getLang,LANGS,t,type MsgKey} from '../i18n';
import {currentBoard} from '../data';
import {QUALITIES} from './quality';
import {DESKTOP} from './platform';
import {BACKGROUNDS} from './setupBackground';
import {audio} from './audio';
import {fillOwnMusic,handleOwnMusic,ownMusicHtml,showMusicSource,type MusicSource} from './ownMusic';
import {type Settings,TEXT_SIZES,MOTIONS,LANG_EVENT,loadSettings,saveSettings,parseSettings,applySettings,resolveLang} from './settings';

const categories = [
  ['graphics', 'overview'],
  ['audio', 'music'],
  ['game', 'flag'],
  ['access', 'help'],
  ['language', 'online'],
  ['performance', 'career'],
  ['updates', 'save'],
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

function dialogHtml(s: Settings, music: MusicSource): string {
  const langs = [{ id: 'auto', label: t('settings.langAuto') }, ...LANGS];
  const groups = categories.filter(([id])=>id!=='updates'||DESKTOP);
  const tabs=groups.map(([id,icon])=>{
    return `<button type="button" role="tab" id="option-${id}" data-category="${id}" aria-controls="panel-${id}">
      ${toolIcon(icon)}<span>${t(`settings.cat.${id}` as MsgKey)}</span></button>`;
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
      ${ownMusicHtml(music)}
      <fieldset><legend>${t('settings.volumes')}</legend>
        <label class="range">${toolIcon('sound')} ${t('tools.sfxShort')} <input type="range" name="sfxVolume" min="0" max="100" step="5" value="${s.sfxVolume}"><output>${s.sfxVolume}%</output></label>
        <label class="range" data-music-volume ${music==='own'?'hidden':''}>${toolIcon('music')} ${t('tools.music')} <input type="range" name="musicVolume" min="0" max="100" step="5" value="${s.musicVolume}"><output>${s.musicVolume}%</output></label>
      </fieldset>
      ${currentBoard()==='lago'?`<fieldset><legend>${t('settings.volumes3d')}</legend>${lakeControls(['ambient','characters'])}</fieldset>`:''}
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
      ${panel('performance')}
      ${currentBoard()==='lago'?`<fieldset><legend>${t('settings.cat.performance')} · 3D</legend>
        ${lakeControls(['fps','energy','counter','scale','shadows','water','trees'])}
      </fieldset>`:''}
      <fieldset><legend>${t('settings.table')}</legend>${lakeControls(currentBoard()==='lago'?['hud','immersive','camera','motion','tempo']:['hud','immersive'])}</fieldset>
      </section>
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
  let music:MusicSource=audio.ownMusic?'own':'game';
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
    // il mini lettore sta sul tavolo: si chiude la finestra per vederlo
    if(DESKTOP && (e.target as Element).closest('[data-spotify]')){
      dialog.close();
      void import('./spotify').then((m)=>m.showSpotify(()=>onChange(loadSettings())));
    }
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
    dialog.innerHTML=dialogHtml(settings,music);
    if(meter)dialog.querySelector('[data-quality-hint]')?.after(meter);
    select(active);
    fillOwnMusic(dialog);
    if(DESKTOP)mountUpdate();
  }
  document.body.append(dialog);
  // solo nell'app per Mac: riquadro "Aggiorna l'app" (pezzo a parte)
  const mountUpdate = () => {
    const box = dialog.querySelector<HTMLElement>('[data-app-update]');
    if (box) void import('./desktopUpdate').then((m) => m.mountUpdatePanel(box));
    const track = dialog.querySelector<HTMLElement>('[data-local-track]');
    if (track) void import('./localTrack').then((m) => m.mountTrackPanel(track, () => onChange(loadSettings()), true));
  };
  // canzoni del computer: il pezzo a parte sa se sono loro a suonare
  if (DESKTOP && !audio.ownMusic) void import('./localTrack').then(async (m) => {
    await m.restoreTrack().catch(() => {});
    if (music !== 'game' || !m.songsActive() || !dialog.isConnected) return;
    music = 'songs';
    showMusicSource(dialog, music);
  });
  // una sola musica per volta: chi suonava prima si ferma
  const chooseMusic = (source: MusicSource) => {
    music = source;
    if ((source === 'own') !== audio.ownMusic) audio.setOwnMusic(source === 'own');
    if (DESKTOP && source !== 'own') void import('./localTrack').then(async (m) => {
      if (source === 'songs') await m.useSongs();
      else m.useGameMusic();
      onChange(loadSettings());
    });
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
    if (handleOwnMusic(input, dialog, chooseMusic)) {
      onChange(next);
      return;
    }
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
  // Invio nel campo del link non deve ricaricare la pagina
  dialog.addEventListener('submit', (e) => {
    if ((e.target as Element).matches('[data-settings]')) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    // dopo un cambio di lingua la pagina è stata ridisegnata: il focus va al pulsante delle impostazioni
    (back?.isConnected ? back : document.querySelector<HTMLElement>('[data-settings], [data-action="settings"]'))?.focus();
  });
  dialog.showModal();
}
