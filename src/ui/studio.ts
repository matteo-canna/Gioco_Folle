import { t,spaceName } from '../i18n';
import { netWorth, type GameContext, type GameState } from '../engine';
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

export function studio(dialog:HTMLElement, replay:Replay, frames:GameState[], moments:KeyMoment[], ctx:GameContext, stop:()=>void, chapters:()=>Promise<import('../contracts/cycle2').ReplayChapter[]>){
  const panel=document.createElement('details');
  panel.className='chapters';
  panel.innerHTML=`<summary>${t('studio.chapters')}</summary>
    <div><select aria-label="${t('studio.all')}"><option value="-1">${t('studio.all')}</option>
    ${frames[0].players.map(p=>`<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}</select>
    <select aria-label="${t('studio.chapters')}"></select>
    <select aria-label="${t('studio.changes')}"><option value="">${t('studio.all')}</option>
    ${[...new Set(moments.map(m=>m.type))].map(k=>`<option value="${k}">${t(`studio.${k}`)}</option>`).join('')}</select>
    <select aria-label="${t('studio.compare')}"></select>
    <button data-side="0">${t('studio.before')}</button><button data-side="1">${t('studio.after')}</button></div><output></output><section class="replay-trend"></section>`;
  dialog.append(panel);
  const [player,chapter,kind,compare]=panel.querySelectorAll('select');
  const output=panel.querySelector('output')!;
  const trend=panel.querySelector<HTMLElement>('.replay-trend')!;
  function drawTrend(index:number) {
    const seat=Number(player.value)<0 ? frames[index].current : Number(player.value);
    const anchor=compare.value===''?0:Number(compare.value)+1;
    const end=frames.length-1;
    const steps=new Set([anchor,index,end]);
    for(let i=0;i<end;i+=Math.ceil(end/100))steps.add(i);
    const values=[...steps].sort((a,b)=>a-b).map(i=>({
      i,cash:frames[i].players[seat].money,worth:netWorth(frames[i],ctx,seat)
    }));
    const amounts=values.flatMap(v=>[v.cash,v.worth]);
    const low=Math.min(0,...amounts), span=Math.max(1,Math.max(...amounts)-low);
    const x=(i:number)=>Math.round(4+i/end*312);
    const line=(key:'cash'|'worth')=>values.map(v=>x(v.i)+','+Math.round(86-(v[key]-low)/span*80)).join(' ');
    const a=values.find(v=>v.i===anchor)!, b=values.find(v=>v.i===index)!;
    trend.innerHTML=`<b>${escapeHtml(frames[index].players[seat].name)} · #${anchor} → #${index}</b>
      <svg viewBox="0 0 320 92" aria-hidden="true" fill="none" stroke-width="2">
        <path stroke="currentColor" opacity=".45" stroke-dasharray="3 4" d="M${x(anchor)} 0v92 M${x(index)} 0v92"/>
        <polyline stroke="#f8d781" points="${line('worth')}"/><polyline stroke="#74e6d0" points="${line('cash')}"/>
      </svg><span>${t('player.cash')} · ${money(a.cash)} → ${money(b.cash)}</span>
      <span>${t('career.worth')} · ${money(a.worth)} → ${money(b.worth)}</span>`;
  }
  function jump(after:number){
    stop();
    if(!chapter.value)return;
    const i=Number(chapter.value);
    drawTrend(i+after);
    replay.seek((i+after)/(frames.length-1));
    output.textContent=changesBetween(frames[i],frames[i+1]).join(' · ') || t('studio.'+ (after?'after':'before') as 'studio.before'|'studio.after');
  }
  function populate(){
    const id=Number(player.value);
    const list=moments.filter(m=>(id<0 || m.players.includes(id)) && (!kind.value||kind.value===m.type));
    chapter.replaceChildren(...list.map(m=>new Option(`#${m.round} · ${t(`studio.${m.type}`)} · ${frames[0].players[m.players[0]].name}`,String(m.move))));
    output.textContent=list.length?'':'—';
    panel.querySelectorAll<HTMLButtonElement>('button[data-side]').forEach(button=>button.disabled=!list.length);
    chapter.disabled=!list.length;
    trend.replaceChildren();
    compare.replaceChildren(new Option(t('studio.compare'),''),...Array.from(chapter.options,o=>new Option(o.text,o.value)));
    compare.disabled=!list.length;
  }
  populate();
  compare.onchange=()=>jump(1);
  kind.onchange=player.onchange=()=>{populate();jump(1);};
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
