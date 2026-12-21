import {lakePrefs} from './lakePrefs';
import {netWorth} from '../engine';
import { board,cards } from '../data';
import type { GameState } from '../engine';
import { getLang, t } from '../i18n';
import { motionReduced } from './motion';
import './styles/lakeHud.css';

const labels = {
  it:['Tutto','Soldi','Proprietà','Turni','Espandi','Riduci','Dettagli'],
  en:['All','Money','Properties','Turns','Expand','Collapse','Details'],
  es:['Todo','Dinero','Propiedades','Turnos','Ampliar','Reducir','Detalles'],
};
const groups = ['', 'payment finance', 'purchase build trade auction', 'dice move'];
const memory = new WeakMap<HTMLElement,{seat:number; open:Set<number>; bid?:number; manual:boolean; previous?:GameState}>();

function journal(game:HTMLElement) {
  const log = game.querySelector<HTMLOListElement>('.operations .log')!;
  const words = labels[getLang()];
  let tools = game.querySelector<HTMLElement>('.lake-tools');
  if (!tools) {
    tools = document.createElement('div');
    tools.className='lake-tools';
    log.before(tools);
    const filter=document.createElement('select');
    filter.ariaLabel=t('log.title');
    groups.forEach((value,i)=>filter.add(new Option(words[i],value)));
    filter.onchange=()=>{log.scrollTop=0; journal(game)};
    const expand=document.createElement('button');
    expand.type='button';
    expand.onclick=()=>{log.classList.toggle('long');journal(game)};
    const fold=document.createElement('button');
    fold.type='button';
    fold.ariaLabel=t('log.title');
    const sync=()=>{
      fold.textContent=log.hidden?'＋':'−';
      fold.setAttribute('aria-expanded',String(!log.hidden));
      expand.disabled=log.hidden;
    };
    fold.onclick=()=>{log.hidden=!log.hidden;sync()};
    sync();
    tools.append(filter,expand,fold);
  }
  const expanded=log.classList.contains('long');
  const button=tools.querySelector('button')!;
  button.textContent=words[expanded?5:4];
  button.setAttribute('aria-expanded',String(expanded));
  const filter=tools.querySelector('select')!.value.split(' ');
  const key=String(expanded)+filter.join('-');
  if(log.firstElementChild?.getAttribute('data-filter')===key)return;
  log.firstElementChild?.setAttribute('data-filter',key);
  let last:HTMLElement|undefined, count=1;
  for(const [i,row] of Array.from(log.querySelectorAll('li')).entries()){
    row.value=log.start-i;
    const type=row.dataset.operation!;
    const duplicate=!expanded && last && type===last.dataset.operation &&
      row.children[1]?.textContent===last.children[1]?.textContent;
    row.hidden=!!duplicate || (!!filter[0] && !filter.includes(type));
    delete row.dataset.times;
    if(duplicate && last) last.dataset.times='×'+(++count);
    else { last=row; count=1; }
  }
}

export function lakeHud(game:HTMLElement,s:GameState,pace:number,selected?:string|null){
  game.classList.add('lake-hud');
  game.style.setProperty('--hud-scale',String(lakePrefs.hud/100));
  game.classList.toggle('lake-auto',!!lakePrefs.immersive);
  const wealth=s.players.map((_,i)=>Math.max(0,netWorth(s,{board,cards},i)));
  const max=Math.max(1,...wealth);
  const list=game.querySelector<HTMLElement>('.players-list')!;
  if(!memory.has(game)) memory.set(game,{seat:-1,open:new Set(),manual:false});
  const m=memory.get(game)!;
  const changed=m.seat!==s.current;
  const animate=Number.isFinite(pace)&&!motionReduced();
  game.classList.toggle('lake-motion',animate);
  game.style.setProperty('--lake-time',animate?400/pace+'ms':'0ms');
  const fold=list.querySelector<HTMLButtonElement>('[data-fold]')!;
  if(!m.manual && s.players.length>=7) {
    game.classList.add('compact-players');
    fold.textContent=t('journey.expanded');
    fold.setAttribute('aria-expanded','false');
  }
  fold.onclick=()=>{
    m.manual=true;
    m.open.clear();
    list.querySelectorAll('.peek').forEach(el=>el.classList.remove('peek'));
    list.querySelectorAll('.lake-info').forEach(el=>el.setAttribute('aria-expanded','false'));
  };
  for(const row of list.querySelectorAll<HTMLElement>('.player')){
    const seat=Number(row.dataset.seat);
    const p=s.players[seat];
    const head=row.querySelector<HTMLElement>('.player-head')!;
    const info=row.querySelector<HTMLButtonElement>('.lake-info')??document.createElement('button');
    info.type='button';
    info.className='lake-info';
    info.ariaLabel=labels[getLang()][6]+' · '+p.name;
    const assets=Object.values(s.ownership).filter(o=>o.owner===seat);
    const status=row.querySelector('.player-meta span')!.textContent!;
    info.textContent=(p.bankrupt||p.inJail||p.left?status:'⌂ '+assets.length+' · '+status);
    info.title=p.name+' · '+info.textContent;
    const sync=()=>{
      row.classList.toggle('peek',m.open.has(seat));
      info.setAttribute('aria-expanded',String(m.open.has(seat)));
    };
    info.onclick=()=>{if(m.open.has(seat))m.open.delete(seat);else m.open.add(seat);sync()};
    head.style.setProperty('--wealth',100*wealth[seat]/max+'%');
    if(!info.parentElement)head.after(info);
    sync();
    head.querySelector('strong')!.title=p.name;
    if(animate && p.bankrupt && m.previous?.players[seat] && !m.previous.players[seat].bankrupt){
      row.animate([{opacity:1},{opacity:.4,transform:'translateX(-12px)'}],{duration:850/pace});
      const receiver=assetsOfFormerOwner(m.previous,s,seat);
      for(const id of receiver) list.querySelector('.player[data-seat="'+id+'"] .portrait')?.animate(
        [{scale:'1'},{scale:'1.35'},{scale:'1'}],{duration:800/pace});
    }
  }
  if(s.players.length>=7){
    const pinned=list.querySelector<HTMLElement>('.lake-current')??document.createElement('div');
    pinned.className='lake-current';
    pinned.ariaHidden='true';
    const current=s.players[s.current];
    pinned.textContent=t('player.onTurn')+' · '+current.name;
    if(!pinned.parentElement)fold.before(pinned);
  }
  if(changed){
    const active=list.querySelector<HTMLElement>('.player.active');
    if(active && list.clientHeight){
      const offset=active.getBoundingClientRect().top-list.getBoundingClientRect().top;
      if(offset<40 || offset+active.offsetHeight>list.clientHeight)
        list.scrollBy({top:offset-44,behavior:animate?'smooth':'instant'});
    }
    if(animate)game.querySelector('.turn')?.animate([{opacity:.55,translate:'0 -6px'},{opacity:1,translate:'0 0'}],{duration:380/pace});
  }
  const bid=s.auction?.highestBid;
  if(animate && bid!==undefined && bid!==m.bid){
    game.querySelector('.auction .gavel')?.animate([{rotate:'-35deg'},{rotate:'14deg',offset:.65},{rotate:'0deg'}],{duration:460/pace});
    game.querySelector('.bid-price strong')?.animate([{opacity:.4},{opacity:1}],{duration:450/pace});
  }
  const clock=game.querySelector('[data-clock]');
  if(s.auction && clock)game.querySelector('.auction h4')?.append(clock.cloneNode(true));
  m.seat=s.current;m.bid=bid;m.previous=s;
  journal(game);
  const title=game.querySelector('.card-slot .details h3');
  const space=board.spaces.find(x=>x.id===selected);
  if(title && space?.type==='property'){
    const miniature=document.createElement('span');
    miniature.className='lake-model';
    miniature.ariaHidden='true';
    miniature.style.setProperty('--floors',String(s.ownership[space.id]?.houses??0));
    miniature.style.setProperty('--roof',board.groups.find(g=>g.id===space.group)?.color??'#ed4831');
    title.prepend(miniature);
    game.querySelectorAll<HTMLElement>('.card-slot .rents tr').forEach((row,index)=>{
      row.style.setProperty('--rent',100*space.rent[index]/Math.max(1,...space.rent)+'%');
    });
  }
}

function assetsOfFormerOwner(before:GameState,after:GameState,seat:number){
  const recipients=new Set<number>();
  for(const [key,item] of Object.entries(before.ownership)){
    const owner=after.ownership[key]?.owner;
    if(item.owner===seat && owner!==undefined && owner!==seat) recipients.add(owner);
  }
  return recipients;
}
