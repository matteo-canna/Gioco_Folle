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
