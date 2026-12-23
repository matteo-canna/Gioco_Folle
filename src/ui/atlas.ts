import { board } from '../data';
import type { GameState } from '../engine';
import { t, spaceName } from '../i18n';
import { groupSymbol, gridSide, gridPosition, escapeHtml, groupColor, money } from './view';
import { playerColor, playerMarks, inkOn } from './characters';
import { chartSvg } from './summary';
import { motionReduced } from './motion';
import type { MoneyChange } from './moments';

export function openAtlas(state: GameState, select: (id:string)=>void, series:import('../analysis/match').SeriesPoint[]) {
  const box = document.createElement('dialog');
  box.className = 'atlas';
  box.setAttribute('aria-label', t('tools.atlas'));
  const marks = playerMarks(state.players);
  const cells = board.spaces.map((s,i) => {
    const {row,col} = gridPosition(i);
    const owner = state.ownership[s.id]?.owner;
    const here = state.players.filter(p=>!p.bankrupt && p.position===i);
    const bg = owner == null ? '#fff3d4' : playerColor(state.players[owner]);
    const label = [spaceName(s.id), owner == null ? '' : t('space.ownedBy',{name:state.players[owner].name}), ...here.map(p=>p.name)].filter(Boolean).join(' · ');
    return `<button data-index="${i}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"
      style="grid-area:${row}/${col};background:${bg};color:${inkOn(bg)};border-top:5px solid ${groupColor(s) ?? '#c39447'}">
      ${s.type==='property'?`<span aria-hidden="true" class="gsym">${groupSymbol(s.group)}</span>`:''}
      ${escapeHtml(owner == null ? String(i+1) : marks[owner])}
      ${here.map(p=>`<i style="background:${playerColor(p)}"></i>`).join('')}</button>`;
  }).join('');
  let history = series.length>1 ? series.map(p=>p.worth) : state.history ?? [];
  box.innerHTML = `<form method="dialog"><strong>${t('tools.atlas')}</strong><button>${t('replay.close')}</button></form>
    <div class="atlas-grid" style="--side:${gridSide()}">${cells}
      <section>${series.length>1 ? `<select aria-label="${t('tools.atlas')}"><option value="worth">${t('career.worth')}</option><option value="cash">${t('career.cash')}</option></select>` : ''}
      <div class="plot">${chartSvg({...state,history})}</div>
      ${history.length>1 ? `<input type="range" min="0" max="${history.length-1}" value="${history.length-1}" aria-label="${t('chart.caption')}">` : ''}
      <div class="atlas-key">${state.players.map(p=>`<span><b style="background:${playerColor(p)};color:${inkOn(playerColor(p))}">${escapeHtml(marks[p.id])}</b> ${escapeHtml(p.name)} <output></output></span>`).join('')}</div>
      </section></div>`;
  const scrub = box.querySelector('input');
  function update() {
    const i = Number(scrub?.value ?? 0);
    box.querySelectorAll('output').forEach((el,j)=>el.textContent = history[i] ? money(history[i][j]) : '');
    box.querySelector('svg')?.style.setProperty('--pos', (2 + 96*i/Math.max(1,history.length-1))+'%');
  }
  box.querySelector('select')?.addEventListener('change',e=>{
    const cash=(e.target as HTMLSelectElement).value==='cash';
    history=series.map(p=>cash?p.cash:p.worth);
    box.querySelector('.plot')!.innerHTML=chartSvg({...state,history});
    if(cash) box.querySelector('figcaption')!.textContent=t('career.cash');
    update();
  });
  scrub?.addEventListener('input',update);
  update();
  box.onclick = e=>{
    const i = (e.target as Element).closest<HTMLElement>('[data-index]')?.dataset.index;
    if(i!=null) { box.close(); select(board.spaces[Number(i)].id); }
  };
  box.onclose = ()=>box.remove();
  document.body.append(box);
  box.showModal();
}

export function transfer(app: HTMLElement, changes: MoneyChange[], pace = 1) {
  if (motionReduced() || changes.length!==2 || changes[0].delta!==-changes[1].delta) return;
  const [a,b] = [...changes].sort((a,b)=>a.delta-b.delta).map(({seat})=>
    app.querySelector(`:is(.player,.ph-p)[data-seat="${seat}"] .portrait`)?.getBoundingClientRect());
  if (!a?.width || !b?.width || !app.animate) return;
  const path = [a,b].map(r=>[r.x+r.width/2,r.y+r.height/2]);
  const lake=!!app.querySelector('.lake-hud');
  const value=Math.abs(changes[0].delta);
  const count=lake?value>=500?9:value>=150?6:3:5;
  for(let i=0;i<count;i++){
    const coin = document.createElement('span');
    coin.className='air-coin'+(lake && i%2?' lake-note':'');
    coin.ariaHidden='true';
    coin.textContent=board.currency.symbol;
    document.body.append(coin);
    const anim = coin.animate(Array.from({length:13},(_,j)=>{
      const u=j/12;
      const [x,y]=path[0].map((v,k)=>v+(path[1][k]-v)*u);
      return {transform:`translate(${x+Math.sin(Math.PI*u)*42}px,${y-Math.sin(Math.PI*u)*36}px) rotateY(${360*u}deg)`,opacity:Math.sin(Math.PI*u)**0.4};
    }),{duration:540/pace,delay:i*65/pace,easing:'ease-in-out'});
    anim.onfinish=anim.oncancel=()=>coin.remove();
  }
}

export function highlights(states: GameState[]) {
  return states.slice(1).map((s,i)=>({
    index:i+1, score:s.players.reduce((n,p,j)=>n+Math.abs(p.money-states[i].players[j].money)
      + (p.bankrupt && !states[i].players[j].bankrupt ? 100000 : 0),0)
  })).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,5).map(x=>x.index).sort((a,b)=>a-b);
}
