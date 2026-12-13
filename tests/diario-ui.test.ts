import {afterEach,expect,it,vi} from 'vitest';
import {board,cards,setBoard} from '../src/data';
import {StageSession,travelBook} from '../src/ui/campaignView';
import {GameSession} from '../src/ui/session';
import {practice} from '../src/ui/practice';
import {STAGES} from '../src/progression/campaign';
import {setLang} from '../src/i18n';

afterEach(()=>{vi.unstubAllGlobals();setLang('it');setBoard('citta');});
it('mantiene la tappa e la sequenza delle mosse alla riapertura',()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)});
  const ctx={board,cards};
  const game=new GameSession(ctx);
  const journey=new StageSession(game,ctx);
  const use=(id:string)=>{ctx.board=setBoard(id);};
  expect(journey.start(STAGES[0].id,'Ada',use)).toBe(true);
  game.apply({type:'roll'});
  game.save();
  journey.persist();
  expect(travelBook()).toContain('resume-stage');
  const next=new GameSession(ctx);
  next.load();
  const resumed=new StageSession(next,ctx);
  resumed.restore();
  expect(resumed.active?.id).toBe(STAGES[0].id);
  expect(next.actions).toEqual(game.actions);
  expect(resumed.start(STAGES[0].id,'Altra',use)).toBe(true);
  expect(next.actions).toEqual(game.actions);
  expect(next.state?.players[0].name).toBe('Ada');
});
it.each(['it','en','es'] as const)('mostra dodici prove senza toccare la città attiva in %s',lang=>{
  setLang(lang);
  const initial=board;
  const html=practice();
  expect(html.match(/data-exercise=/g)).toHaveLength(12);
  expect(html).not.toMatch(/undefined|NaN|\{amount\}/);
  expect(board).toBe(initial);
});

import logs from './fixtures/ciclo2/registri-campagna.json';
import {createStageGame,emptyCampaign,recordStage,evaluateStage,stageViews} from '../src/progression/campaign';
import {journal} from '../src/ui/journal';
import type {Action} from '../src/engine';

it('mostra medaglie e rami di tutte le 18 tappe dopo partite legali',()=>{
  let p=emptyCampaign();
  for(const d of STAGES){
    const ctx={board:setBoard(d.boardId),cards};
    const log=(logs as unknown as Record<string,{seed:number;actions:Action[]}>)[d.id];
    const start=createStageGame(d.id,ctx,'Ada',log.seed);
    const out=evaluateStage(d,start,log.actions,ctx);
    expect(out.main).toBe(true);
    p=recordStage(p,out,'ui-'+d.id);
  }
  const html=journal(STAGES,stageViews(p),p);
  expect(html.match(/class="medal (oro|argento|bronzo)"/g)).toHaveLength(18);
  expect(html).not.toContain('chapter.');
  expect(html).not.toContain('journey-stage locked');
},30000);

it('riprende una sfida senza sostituire la campagna',()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});
  const ctx={board,cards};
  const game=new GameSession(ctx);
  const journey=new StageSession(game,ctx);
  const use=(id:string)=>{ctx.board=setBoard(id);};
  journey.start(STAGES[0].id,'Ada',use);
  const previous=data.get('sdrogopoli-campagna');
  expect(previous).toBeTruthy();
  expect(journey.start('day:2026-01-03','Ada',use)).toBe(true);
  game.save();
  const next=new GameSession(ctx);
  next.load();
  const resumed=new StageSession(next,ctx);
  resumed.restore();
  expect(resumed.isChallenge).toBe(true);
  expect(data.get('sdrogopoli-campagna')).toEqual(previous);
});
