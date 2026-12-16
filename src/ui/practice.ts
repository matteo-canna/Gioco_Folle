import { createEngineClient } from '../analysis/engineClient';
import { EXERCISES, exerciseStart, hintFor, compareChoices, gradeExercise } from '../analysis/training';
import { boardChoice,cards } from '../data';
import { boardTitle,t,spaceName } from '../i18n';
import { projectLabel } from './projectArt';
import { simulation } from './journal';
import { escapeHtml as esc,money } from './view';

function exercise(i:number){
  const def=EXERCISES[i];
  const ctx={board:boardChoice(def.boardId).data,cards};
  const state=exerciseStart(def,ctx);
  const labels=def.choices.map(a=>{
    const id='spaceId' in a?a.spaceId:def.landOn;
    const sp=ctx.board.spaces.find(x=>x.id===id);
    const space=sp?spaceName(sp.id):'';
    switch(a.type){
      case 'buy':return t('btn.buy',{space,amount:money(sp&&'price' in sp?sp.price:0)});
      case 'build':return space+' · '+t('btn.build',{amount:money(sp?.type==='property'?sp.housePrice:0)});
      case 'mortgage':return space+' · '+t('btn.mortgage',{amount:money(sp&&'mortgage' in sp?sp.mortgage:0)});
      case 'contributeProject':return projectLabel(a.projectId)+' · '+money(a.amount);
      case 'bid':return t('btn.bid',{amount:money(a.amount)});
      case 'pass':return t('btn.pass');
      case 'endTurn':return t('btn.endTurn');
      case 'decline':return t('btn.decline');
      default:return t('btn.roll');
    }
  });
  return {state,ctx,def,labels};
}

export function practice(){
  return `<details class="travel"><summary>${t('book.simulation')} · ${t('book.simulationHint', { n: EXERCISES.length })}</summary>
    ${EXERCISES.map((d,i)=>{const {state,labels}=exercise(i);return `<details class="journey-stage" data-exercise="${i}"><summary>${esc(boardTitle(d.boardId))} · ${i%4+1}</summary>
      <div>${t('studio.reserve')} · ${money(state.players[0].money)}
      ${labels.map((label,j)=>`<button type="button" data-attempt="${j}">${esc(label)}</button>`).join('')}
      <button type="button" data-practice-hint>${t('spec.hint')} 1/3</button>
      <ol aria-live="polite"></ol>
      <section aria-live="polite"></section></div></details>`}).join('')}</details>`;
}

export async function tryChoice(button:HTMLElement){
  const box=button.closest<HTMLElement>('[data-exercise]');
  if(!box || box.getAttribute('aria-busy')==='true')return;
  const {state,ctx,def,labels}=exercise(Number(box.dataset.exercise));
  const used=Number(box.dataset.hints??0);
  if(button.hasAttribute('data-practice-hint')){
    const count=hintFor(def,used).length;
    const first=def.choices[0];
    const action=first.type;
    const field=action==='buy'?'lot':action==='bid'?'auction':action==='build'?'build':action==='contributeProject'?'project':'mortgage';
    const hints=[t('hint.reserve'),t(('hint.'+field) as import('../i18n').MsgKey),t('hint.compare')];
    box.dataset.hints=String(count);
    box.querySelector('ol')!.innerHTML=hints.slice(0,count).map(h=>`<li>${esc(h)}</li>`).join('');
    button.textContent=t('spec.hint')+' '+Math.min(3,count+1)+'/3';
    if(count===3)button.setAttribute('disabled','');
    return;
  }
  const status=box.querySelector('section')!;
  status.innerHTML=`<progress></progress> ${t('spec.thinking')}`;
  box.setAttribute('aria-busy','true');
  const options={samples:12,horizonRounds:3};
  const client=createEngineClient();
  let result;
  try {
    result=await client.compareChoices(state,ctx,def.choices,options);
  } catch {
    result=compareChoices(state,ctx,def.choices,options);
  } finally {
    client.dispose();
    box.removeAttribute('aria-busy');
  }
  if(!box.isConnected)return;
  const choice=Number(button.dataset.attempt);
  const attempt=gradeExercise(def,result,choice,box.dataset.retry?2:1,used);
  const retry=!attempt.correct&&!box.dataset.retry;
  box.dataset.retry='1';
  box.querySelector('section')!.innerHTML=(attempt.correct?'✓ ':'✗ ')+esc(labels[choice])+(retry?'':simulation(result,labels));
  box.querySelectorAll<HTMLButtonElement>('[data-attempt]').forEach(b=>b.disabled=!retry||b===button);
}
