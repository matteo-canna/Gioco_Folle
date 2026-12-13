import { EXERCISES, exerciseStart, compareChoices, gradeExercise } from '../analysis/training';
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
  return `<details class="travel"><summary>${t('book.simulation')} · ${EXERCISES.length}</summary>
    ${EXERCISES.map((d,i)=>{const {state,labels}=exercise(i);return `<details class="journey-stage" data-exercise="${i}"><summary>${esc(boardTitle(d.boardId))} · ${i%4+1}</summary>
      <div>${t('studio.reserve')} · ${money(state.players[0].money)}
      ${labels.map((label,j)=>`<button type="button" data-attempt="${j}">${esc(label)}</button>`).join('')}
      <section aria-live="polite"></section></div></details>`}).join('')}</details>`;
}

export function tryChoice(button:HTMLElement){
  const box=button.closest<HTMLElement>('[data-exercise]');
  if(!box)return;
  const {state,ctx,def,labels}=exercise(Number(box.dataset.exercise));
  const result=compareChoices(state,ctx,def.choices,{samples:12,horizonRounds:3});
  const choice=Number(button.dataset.attempt);
  const attempt=gradeExercise(def,result,choice,box.dataset.retry?2:1,0);
  const retry=!attempt.correct&&!box.dataset.retry;
  box.dataset.retry='1';
  box.querySelector('section')!.innerHTML=(attempt.correct?'✓ ':'✗ ')+esc(labels[choice])+(retry?'':simulation(result,labels));
  box.querySelectorAll('button').forEach(b=>b.disabled=!retry||b===button);
}
