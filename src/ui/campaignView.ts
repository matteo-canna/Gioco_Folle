import { challengeFor, challengeStage, challengeHistory, challengeArchive, localDate, recordChallenge, finalWorth, challengeScore, createChallengeGame, emptyChallenges } from '../progression/challenges';
import { loadCampaign, loadChallenges, saveCampaign, saveChallenges } from '../progression/saveBundle';
import type {ChallengeDef} from '../contracts/cycle2';
import { archive } from './journal';
import { boardTitle,getLang,t,groupName,type MsgKey } from '../i18n';
import { type GameContext,type GameState,readSave } from '../engine';
import { contributionLimit,contributionMin,findProject } from '../engine/projects';
import { chainChoices,findChain } from '../engine/chains';
import { createStageGame,findStage,STAGES,stageViews,recordStage,emptyCampaign,setCurrentStage,evaluateStage } from '../progression/campaign';
import { careerGameKey } from '../progression/career';
import type { StageDef } from '../contracts/cycle2';
import { readPref,writePref } from './prefs';
import { journal,objective } from './journal';
import { projectLabel,visibleProjects } from './projectArt';
import { boardArt } from './boardArt';
import type { GameSession } from './session';
import { escapeHtml as esc,money } from './view';

const stampKey='sdrogopoli-tappa-data', activeKey='sdrogopoli-sfida-attiva';
function storage(){try{return localStorage;}catch{return null;}}
function progress(){return loadCampaign(storage()).data??emptyCampaign();}
function calendar(){return loadChallenges(storage()).data??emptyChallenges();}
function today(){const d=new Date();return localDate(d,-d.getTimezoneOffset());}
function calendarPanel(){
  const date=today(),p=calendar();
  const day=(c:ChallengeDef)=>{
    const best=challengeHistory(p,c).best;
    return `<div class="tier"><b>${c.date} · ${esc(boardTitle(c.boardId))}</b>
      <span>${objective(c.goal)} · ${t('round.n',{n:c.maxRounds})}</span>
      <small>${c.date===date?t('spec.today'):t('spec.practice')}${best?' · '+t('book.record')+' '+best.score:''}</small>
      <button type="button" data-stage="day:${c.date}">${t('scenarios.play')}</button></div>`;
  };
  const now=challengeFor(date);
  return `<details class="travel"><summary>${t('spec.calendar')}</summary>${now?day(now):''}
    <details><summary>${t('spec.practice')}</summary><div class="city-pages">${challengeArchive(date).reverse().map(day).join('')}</div></details>
    <details><summary>${t('book.record')}</summary>${archive(p.attempts)}</details></details>`;
}

export function travelBook(){
  const p=progress();
  const current=p.current && findStage(p.current.stageId);
  const saved=p.current?.save as {state?:GameState}|undefined;
  const stamp=Number(readPref(stampKey));
  const when=stamp>0 && Number.isFinite(new Date(stamp).getTime())?new Date(stamp).toLocaleString(getLang()):'';
  return `${current && p.current?.save ? `<button type="button" class="resume-stage" data-stage="${current.id}">
    <img alt="" src="${boardArt(current.chapter)}"><span>${t('setup.continue')} · ${esc(boardTitle(current.chapter))} / ${current.order}<br>${objective(current.main)}<br><small>${t('round.n',{n:Number(saved?.state?.round)||1})} · ${esc(when)}</small></span></button>`:''}
    ${journal(STAGES,stageViews(p),p)}${calendarPanel()}`;
}

// Only the session started by this controller can grant a medal.
export class StageSession {
  private initial:GameState|null=null;
  private day?:ChallengeDef;
  get isChallenge(){return !!this.active && !!this.day;}
  private stage?:StageDef;
  result='';
  constructor(private session:GameSession,private ctx:GameContext){}
  get active(){
    return this.session.initial && this.session.initial===this.initial ? this.stage : undefined;
  }
  restore(){
    const date=readPref(activeKey);
    const day=date && challengeFor(date);
    if(day && this.session.initial?.seed===day.seed && this.session.toFile()?.board===day.boardId){
      this.initial=this.session.initial;
      this.day=day;
      this.stage=challengeStage(day);
      return;
    }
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
    if(id.startsWith('day:')){
      const day=challengeFor(id.slice(4));
      if(!day||day.date>today())return false;
      useBoard(day.boardId);
      this.session.start(createChallengeGame(day,this.ctx,name));
      this.day=day;
      this.initial=this.session.initial;
      this.stage=challengeStage(day);
      this.result='';
      writePref(activeKey,day.date);
      return true;
    }
    const p=progress(),def=findStage(id);
    if(!def || !stageViews(p).some(x=>x.id===id && x.state!=='locked'))return false;
    this.day=undefined;
    writePref(activeKey,'');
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
    if(this.day){
      if(file.state.phase!=='gameOver'||this.result)return;
      const outcome=evaluateStage(def,file.initial,file.actions,this.ctx);
      const score=challengeScore(outcome,finalWorth(file.state,this.ctx));
      const entry=recordChallenge(calendar(),this.day,{score,rounds:outcome.rounds,gameKey:this.day.id+'-'+careerGameKey(file.state,0)},today());
      saveChallenges(storage(),entry.progress);
      writePref(activeKey,'');
      this.result=`<section class="travel"><h3>${t('spec.calendar')} · ${this.day.date}</h3>
        ${entry.rewarded?'★ ':''}${score} · ${t('book.record')} ${challengeHistory(entry.progress,this.day).best?.score??score}
        ${entry.delta===null?'':(' ('+(entry.delta>0?'+':'')+entry.delta+')')}</section>`;
      return;
    }
    const p=progress();
    if(file.state.phase!=='gameOver'){
      saveCampaign(storage(),setCurrentStage(p,def.id,file));
      writePref(stampKey,String(Date.now()));
      return;
    }
    const result=evaluateStage(def,file.initial,file.actions,this.ctx);
    const updated=recordStage(p,result,careerGameKey(file.state,0));
    saveCampaign(storage(),updated);
    this.result=`<section class="travel"><h3>${t('book.title')} · ${esc(boardTitle(def.chapter))} / ${def.order}</h3>
      <strong>${result.main?'★ '+t(`book.${result.medal as 'oro'|'argento'|'bronzo'}`):'◇ '+objective(def.main)}</strong>
      ${def.optional.map((g,i)=>`<div>${result.optional[i]?'✓':'◇'} ${objective(g)}</div>`).join('')}</section>`;
  }
  controls(s:GameState){
    const def=this.active;
    if(s.phase==='gameOver'||(!def&&!s.rules?.projects&&!s.rules?.chains))return '';
    const seat=def?0:s.current;
    const choices=chainChoices(s,this.ctx,seat);
    const scheduled=s.chains?.scheduled.filter(c=>c.player===seat)??[];
    const title=this.day?t('spec.calendar')+' · '+this.day.date:def?t(('chapter.'+def.id) as MsgKey):t('town.title');
    const eventTitle=(id:string)=>findChain(id)?t(('event2.'+id) as MsgKey):t('book.chain');
    return `<details class="city-tasks" data-panel="stage-${def?.id??'city'}" ${choices.length?'open':''}>
      <summary>${title}${def?' · '+objective(def.main):''} ${choices.length?'◆':''}</summary>
      ${def?.optional.map(g=>`<small>◇ ${objective(g)}</small>`).join('')??''}
      ${scheduled.map(c=>`<small>${eventTitle(c.chainId)} · ${t('round.n',{n:c.dueRound})} · ${money(c.amount)}${c.ifOwnsGroupStreet?' · '+esc(t('town.condition',{group:groupName(c.ifOwnsGroupStreet)})):''}</small>`).join('')}
      ${choices.map(c=>{
        const conditional=findChain(c.chainId)?.options.find(o=>o.id===c.option)?.later.ifOwnsGroupStreet;
        return `<button type="button" data-action="chainPick" data-chain="${esc(c.chainId)}" data-option="${c.option}" ${c.legal?'':'disabled'}>
        ${eventTitle(c.chainId)} · ${c.option.toUpperCase()} · ${money(c.now)} → ${money(c.later)} · ${t('round.n',{n:s.round+c.delay})}
        ${conditional?' · '+esc(t('town.condition',{group:groupName(conditional)})):''}
        <small>${t('town.cost')} ${money(c.maxCost)}${c.fallback?' · '+t('town.auto'):''}</small></button>`;
      }).join('')}
      ${visibleProjects(s).map(p=>{
        const limit=contributionLimit(s,this.ctx,p.id,seat);
        const min=contributionMin(s,p.id,this.ctx);
        const benefit=findProject(p.id)?.phases[Math.min(p.stage,2)].benefit;
        return `<div class="city-work"><strong>${projectLabel(p.id)} · ${p.stage}/3</strong>
          <progress aria-label="${projectLabel(p.id)}" value="${p.completed?1:p.progress}" max="${p.completed?1:p.target}"></progress>
          <small>${money(p.progress)} / ${money(p.target)} · ${benefit?.kind==='dividend'?money(benefit.amount):'+'+(benefit?.percent??0)+'%'}</small>
          ${limit>0?`<label>${t('book.invest')} <input type="number" min="${min}" max="${limit}" value="${limit}" step="1"></label>
          <button type="button" data-action="fund" data-project="${p.id}">${t('book.invest')}</button>`:''}</div>`;
      }).join('')}</details>`;
  }
}
