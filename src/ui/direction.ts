import type { Beat, BeatType, Party, StepPace } from '../contracts/cycle3';
import type { GameState } from '../engine';
import { t } from '../i18n';
import { toolIcon, type ToolIconName } from './mapTools';
import { operationBeatCategory } from './operationStyle';
import { motionReduced } from './motion';
import { openScene } from './scene';
import './styles/direction.css';

// Grammatica dei gesti. L'icona e il verso restano distinguibili senza colore.
export const cues = {
  dice:['dice','rotate(-105deg) scale(.5)'], move:['flag','translateX(-22px) skewX(-15deg)'],
  payment:['tax','translateX(-32px) rotate(-12deg)'], buy:['house','scale(1.7) rotate(-12deg)'],
  decline:['back','translateX(26px)'], auctionStart:['auction','rotate(-75deg)'],
  bid:['plus','translateY(25px)'], auctionPass:['close','translateX(18px) rotate(25deg)'],
  auctionEnd:['auction','translateY(-28px) rotate(-45deg)'], build:['house','translateY(12px) scaleY(.18)'],
  sell:['house','translateY(-18px) rotate(12deg)'], mortgage:['mortgage','perspective(200px) rotateY(110deg)'],
  unmortgage:['save','perspective(200px) rotateY(-100deg)'], card:['card','perspective(180px) rotateY(-125deg)'],
  jail:['lock','translateY(-25px)'], trade:['trade','rotateY(115deg)'],
  transfer:['pin','translateX(-34px)'], project:['project','scaleY(.12)'], chain:['chain','rotate(-85deg) scale(.6)'],
  event:['calendar','rotate(-180deg)'], loan:['vault','translateY(20px) rotate(-8deg)'],
  share:['collection','translateX(20px) rotate(18deg)'], landmark:['hotel','scaleY(.15) translateY(-30px)'],
  goal:['flag','rotate(-20deg) scale(.25)'], groupComplete:['overview','rotateY(-86deg)'],
  hotel:['hotel','translateY(-27px)'], bankrupt:['mortgage','scale(1.3) rotate(18deg)'],
  turn:['pawn','translateX(-15px)'], gameOver:['trophy','scale(.3) rotate(12deg)'],
} satisfies Record<BeatType, [ToolIconName,string]>;

function receipt(b: Beat, state: GameState) {
  const who = (p?: Party) => typeof p === 'number' ? state.players[p]?.name ?? '' :
    p === 'bank' ? t('stage.bank') : p === 'pot' ? t('stage.pot') : '';
  const endpoints = b.owner ? [who(b.owner.from ?? 'bank'),who(b.owner.to ?? 'bank')] :
    b.type === 'payment' ? [who(b.from),who(b.to)] : [];
  const sum = b.amount ? 'Ƒ ' + b.amount : '';
  return endpoints.length ? [endpoints[0],sum,endpoints[1]].filter(Boolean).join(' → ') : sum;
}

// Avvia dopo il render, sullo stesso orologio dei suoni. Nessuna coda di callback.
export function direct(script: StepPace, state: GameState) {
  const box = document.getElementById('beat-ribbon') ?? document.createElement('div');
  box.id = box.className = 'beat-ribbon';
  box.setAttribute('aria-hidden','true');
  document.querySelector('.operation-feedback')?.append(box);
  box.replaceChildren();
  const reduced = motionReduced();
  const effects: Animation[] = [];
  const timers: number[] = [];
  const stage = document.querySelector('.game .stage');
  if (!stage) return;
  const scene = reduced ? undefined : openScene(state);
  const cancel = () => { scene?.close(); timers.forEach(id=>clearTimeout(id)); for (const effect of effects) effect.cancel(); box.replaceChildren(); };
  const motion = (el:Element, frames:Keyframe[], at:number, ms:number) => {
    const a=el.animate(frames,{delay:at,duration:reduced?Math.min(140,ms):ms,fill:'backwards',easing:'cubic-bezier(.22,.74,.3,1)'});
    effects.push(a);
    return a;
  };
  for (const {beat:b,at,ms,skipped} of script.beats) {
    if (!skipped && ms) scene?.run(b, at, ms);
    if (skipped || !ms || b.type==='dice' || (b.type==='move' && !b.passGo) || b.type==='card') continue;
    const [icon,start]=cues[b.type];
    const release=b.type==='jail' && b.jail!=='in';
    const mark=document.createElement('span');
    mark.className='beat-mark';
    mark.dataset.beat=b.type;
    mark.dataset.operation = operationBeatCategory(b.type);
    const glyph=release ? b.jail==='double'?'dice':b.jail==='card'?'card':'tax' : icon;
    mark.innerHTML=`<span class="operation-icon">${toolIcon(glyph)}</span>`;
    const line=receipt(b,state);
    if(line) mark.append(document.createTextNode(line));
    // Solo i sigilli attivi partecipano alla disposizione, anche nei pagamenti multipli.
    const mount = () => {
      if (!stage.isConnected) return;
      while (box.childElementCount >= 3) box.firstElementChild?.remove();
      box.append(mark);
    };
    const from = release ? 'translateY(20px)' : start;
    const exit = b.type==='sell'||b.type==='bankrupt'?'translateY(24px) scale(.5)':b.type==='transfer'?'translateX(38px)':'translateY(-12px)';
    timers.push(window.setTimeout(() => {
    mount();
    motion(mark,[{opacity:0,transform:reduced?'none':from},{opacity:1,transform:'none',offset:.27},
      {opacity:1,transform:'none',offset:.78},{opacity:0,transform:reduced?'none':exit}],0,ms).onfinish=()=>mark.remove();
    }, at));
    if (reduced) continue;
    const cell = b.spaces.length && stage.querySelector('[data-space="'+CSS.escape(b.spaces[0])+'"]');
    if(cell && ['buy','build','mortgage','unmortgage','sell','transfer','landmark'].includes(b.type)){
      motion(cell,[{transform:'none'},{transform:b.type.includes('mortgage')?from:'scale(.89)'},{transform:'none'}],at,ms);
    }
    const seat = b.type==='payment'?b.to:b.players[0];
    const portrait=typeof seat==='number' && document.querySelector(':is(.player,.ph-p)[data-seat="'+seat+'"] .portrait-img');
    if(portrait) motion(portrait,[{transform:'none'},{transform:'translateY(-4px) rotate(-5deg)'},{transform:'none'}],at,ms);
  }
  return cancel;
}
