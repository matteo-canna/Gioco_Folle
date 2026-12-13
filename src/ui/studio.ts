import { t,spaceName } from '../i18n';
import type { GameState } from '../engine';
import type { KeyMoment } from '../analysis/match';
import { escapeHtml, money } from './view';
import type { Replay } from './replay';

export function changesBetween(a:GameState,b:GameState){
  const rows:string[]=[];
  for(const p of b.players){
    const old=a.players[p.id].money;
    if(p.money!==old)rows.push(`${p.name} · ${money(old)} → ${money(p.money)}`);
  }
  for(const id of new Set([...Object.keys(a.ownership),...Object.keys(b.ownership)])){
    const before=a.ownership[id]?.owner,after=b.ownership[id]?.owner;
    if(before!==after)rows.push(`${spaceName(id)} · ${a.players[before]?.name??'—'} → ${b.players[after]?.name??'—'}`);
  }
  const bid=b.auction;
  if(bid && !bid.secret && bid.highestBidder!=null && a.auction?.highestBid!==bid.highestBid)
    rows.push(`${b.players[bid.highestBidder].name} · ${spaceName(bid.spaceId)} · ${money(bid.highestBid)}`);
  return rows;
}

export function studio(dialog:HTMLElement, replay:Replay, frames:GameState[], moments:KeyMoment[], stop:()=>void, chapters:()=>Promise<import('../contracts/cycle2').ReplayChapter[]>){
  const panel=document.createElement('details');
  panel.className='chapters';
  panel.innerHTML=`<summary>${t('studio.chapters')}</summary>
    <div><select aria-label="${t('studio.all')}"><option value="-1">${t('studio.all')}</option>
    ${frames[0].players.map(p=>`<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}</select>
    <select aria-label="${t('studio.chapters')}"></select>
    <button data-side="0">${t('studio.before')}</button><button data-side="1">${t('studio.after')}</button></div><output></output>`;
  dialog.append(panel);
  const [player,chapter]=panel.querySelectorAll('select');
  const output=panel.querySelector('output')!;
  function jump(after:number){
    stop();
    if(!chapter.value)return;
    const i=Number(chapter.value);
    replay.seek((i+after)/(frames.length-1));
    output.textContent=changesBetween(frames[i],frames[i+1]).join(' · ') || t('studio.'+ (after?'after':'before') as 'studio.before'|'studio.after');
  }
  function populate(){
    const id=Number(player.value);
    const list=moments.filter(m=>id<0 || m.players.includes(id));
    chapter.replaceChildren(...list.map(m=>new Option(`#${m.round} · ${t(`studio.${m.type}`)} · ${frames[0].players[m.players[0]].name}`,String(m.move))));
    output.textContent=list.length?'':'—';
    panel.querySelectorAll<HTMLButtonElement>('button[data-side]').forEach(button=>button.disabled=!list.length);
    chapter.disabled=!list.length;
  }
  populate();
  player.onchange=()=>{populate();jump(1);};
  chapter.onchange=()=>jump(1);
  let indexed=false;
  panel.ontoggle=async()=>{
    if(!panel.open)return;
    if(!indexed){
      indexed=true;
      const nav=document.createElement('div');
      const parts=await chapters();
      if(!panel.isConnected)return;
      for(const c of parts){
        if(c.toState<=c.fromState)continue;
        const button=document.createElement('button');
        button.type='button';
        button.textContent=t(`studio.${c.id}`)+' · '+c.fromRound+'–'+c.toRound;
        button.onclick=()=>{
          stop();
          replay.seek(c.fromState/(frames.length-1));
          output.textContent=button.textContent;
        };
        nav.append(button);
      }
      panel.querySelector('summary')!.after(nav);
    }
    if(panel.open)jump(1);
  };
  panel.querySelectorAll('button').forEach(button=>button.onclick=()=>jump(Number(button.dataset.side)));
}
