import { boardTitle,t } from '../i18n';
import { type GameContext,type GameState,readSave } from '../engine';
import { contributionLimit,contributionMin,findProject } from '../engine/projects';
import { chainChoices,findChain } from '../engine/chains';
import { createStageGame,findStage,STAGES,stageViews,recordStage,parseCampaign,setCurrentStage,evaluateStage } from '../progression/campaign';
import { careerGameKey } from '../progression/career';
import type { StageDef } from '../contracts/cycle2';
import { readPref,writePref } from './prefs';
import { journal,objective } from './journal';
import { projectLabel,visibleProjects } from './projectArt';
import { boardArt } from './boardArt';
import type { GameSession } from './session';
import { escapeHtml as esc,money } from './view';

const key='sdrogopoli-campagna';
function progress(){
  try{return parseCampaign(JSON.parse(readPref(key)??'null'));}
  catch{return parseCampaign(null);}
}

export function travelBook(){
  const p=progress();
  const current=p.current && findStage(p.current.stageId);
  return `${current && p.current?.save ? `<button type="button" class="resume-stage" data-stage="${current.id}">
    <img alt="" src="${boardArt(current.chapter)}"><span>${t('setup.continue')} · ${esc(boardTitle(current.chapter))} / ${current.order}<br>${objective(current.main)}</span></button>`:''}
    ${journal(STAGES,stageViews(p),p)}`;
}

// Only the session started by this controller can grant a medal.
export class StageSession {
  private initial:GameState|null=null;
  private stage?:StageDef;
  result='';
  constructor(private session:GameSession,private ctx:GameContext){}
  get active(){
    return this.session.initial && this.session.initial===this.initial ? this.stage : undefined;
  }
  restore(){
    const saved=progress().current;
    const def=saved && findStage(saved.stageId);
    if(!def || !saved?.save || !this.session.initial)return;
    const file=readSave(saved.save,this.ctx,def.setup.seed);
    if(!file || file.board!==def.boardId || file.initial.seed!==this.session.initial.seed ||
      JSON.stringify(file.actions)!==JSON.stringify(this.session.actions))return;
    this.initial=this.session.initial;
    this.stage=def;
    this.result='';
  }
  start(id:string,name:string,useBoard:(id:string)=>void){
    const p=progress(),def=findStage(id);
    if(!def || !stageViews(p).some(x=>x.id===id && x.state!=='locked'))return false;
    useBoard(def.boardId);
    const saved=p.current?.stageId===id ? p.current.save : null;
    const file=saved ? readSave(saved,this.ctx,def.setup.seed) : null;
    if(file && file.board===def.boardId && file.initial.seed===def.setup.seed)this.session.open(file);
    else this.session.start(createStageGame(id,this.ctx,name));
    this.initial=this.session.initial;
    this.stage=def;
    this.result='';
    this.persist();
    return true;
  }
  persist(){
    const def=this.active, file=this.session.toFile();
    if(!def||!file)return;
    const p=progress();
    if(file.state.phase!=='gameOver'){
      writePref(key,JSON.stringify(setCurrentStage(p,def.id,file)));
      return;
    }
    const result=evaluateStage(def,file.initial,file.actions,this.ctx);
    const updated=recordStage(p,result,careerGameKey(file.state,0));
    writePref(key,JSON.stringify(updated));
    this.result=`<section class="travel"><h3>${t('book.title')} · ${esc(boardTitle(def.chapter))} / ${def.order}</h3>
      <strong>${result.main?'★ '+t(`book.${result.medal as 'oro'|'argento'|'bronzo'}`):'◇ '+objective(def.main)}</strong>
      ${def.optional.map((g,i)=>`<div>${result.optional[i]?'✓':'◇'} ${objective(g)}</div>`).join('')}</section>`;
  }
  controls(s:GameState){
    const def=this.active;
    if(!def||s.phase==='gameOver')return '';
    const choices=chainChoices(s,this.ctx,0);
    return `<details class="city-tasks" data-panel="stage-${def.id}">
      <summary>${t('book.title')} · ${def.order} / 5 · ${objective(def.main)} ${choices.length?'◆':''}</summary>
      ${def.optional.map(g=>`<small>◇ ${objective(g)}</small>`).join('')}
      ${choices.map(c=>{
        const conditional=findChain(c.chainId)?.options.find(o=>o.id===c.option)?.later.ifOwnsGroupStreet;
        return `<button type="button" data-action="chainPick" data-chain="${esc(c.chainId)}" data-option="${c.option}" ${c.legal?'':'disabled'}>
        ${c.option.toUpperCase()} · ${money(c.now)} → ${money(c.later)} · ${t('round.n',{n:s.round+c.delay})}
        ${conditional?' · '+esc(conditional):''}</button>`;
      }).join('')}
      ${visibleProjects(s).map(p=>{
        const limit=contributionLimit(s,this.ctx,p.id,0);
        const min=contributionMin(s,p.id);
        const benefit=findProject(p.id)?.phases[Math.min(p.stage,2)].benefit;
        return `<div class="city-work"><strong>${projectLabel(p.id)} · ${p.stage}/3</strong>
          <progress aria-label="${projectLabel(p.id)}" value="${p.completed?1:p.progress}" max="${p.completed?1:p.target}"></progress>
          <small>${money(p.progress)} / ${money(p.target)} · ${benefit?.kind==='dividend'?money(benefit.amount):'+'+(benefit?.percent??0)+'%'}</small>
          ${limit>0?`<label>${t('book.invest')} <input type="number" min="${min}" max="${limit}" value="${limit}" step="1"></label>
          <button type="button" data-action="fund" data-project="${p.id}">${t('book.invest')}</button>`:''}</div>`;
      }).join('')}</details>`;
  }
}
