import {audio} from './audio';
import {t} from '../i18n';

const selector='[data-action="toggleMusic"]';
let timer=0,held=false;
function cancel(){clearTimeout(timer);}
function menu(){
  if (!audio.localTrackAvailable) return;
  const dialog=document.createElement('dialog');
  dialog.className='settings-dialog';
  dialog.setAttribute('aria-label',t('tools.music'));
  const box=document.createElement('fieldset');
  const title=document.createElement('legend');
  title.textContent=t('tools.music');
  box.append(title);
  for(const [index,name] of ['La Passion · Tanzen Vision','Gioco Folle! · Original'].entries()){
    const b=document.createElement('button');
    b.textContent=(audio.passion===(index===0)?'✓ ':'')+name;
    b.style.cssText='display:block;width:100%;margin:8px 0;min-height:44px';
    b.onclick=()=>{audio.choose(index===0);dialog.close();};
    box.append(b);
  }
  const close=document.createElement('button');
  close.textContent=t('btn.done');close.className='primary';close.onclick=()=>dialog.close();
  dialog.append(box,close);
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
}
document.addEventListener('pointerdown',e=>{
  cancel();held=false;
  if(!audio.localTrackAvailable)return;
  const b=(e.target as Element).closest(selector);
  if(!b||e.button!==0)return;
  timer=window.setTimeout(()=>{if(document.querySelector(selector)){held=true;menu();}},550);
},true);
for(const type of ['pointerup','pointercancel','scroll'])window.addEventListener(type,cancel,true);
document.addEventListener('click',e=>{
  if(held && (e.target as Element).closest(selector)){e.preventDefault();e.stopImmediatePropagation();}
  held=false;
},true);
document.addEventListener('contextmenu',e=>{
  if(audio.localTrackAvailable && (e.target as Element).closest(selector)){e.preventDefault();cancel();if(!held){held=true;menu();}}
});
document.addEventListener('keydown',e=>{
  if(audio.localTrackAvailable && e.key==='ArrowDown' && (e.target as Element).closest(selector)){e.preventDefault();menu();}
});
window.addEventListener('blur',cancel);
