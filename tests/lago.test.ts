import {expect,it} from 'vitest';
import {board,cards,currentBoard,setBoard} from '../src/data';
import {createGame,chooseBotAction,applyAction} from '../src/engine';
import {Mesh,Scene} from 'three';
import {Lake,prosperity} from '../src/ui/three/lake/lake';
import {shoreline} from '../src/ui/three/lake/shore';

it('mantiene le quattro passeggiate e i moli fuori dal telaio del Lago',()=>{
  const {mesh,walks,lamps,cafes,piers}=shoreline(13);
  expect(walks).toHaveLength(4);
  expect(cafes).toHaveLength(8);
  expect(piers).toHaveLength(4);
  expect(new Set(mesh.geometry.getAttribute('finish').array).size).toBe(5);
  expect(lamps.length).toBeGreaterThan(4);
  const p=mesh.geometry.getAttribute('position');
  let edge=Infinity;
  for(let i=0;i<p.count;i++)edge=Math.min(edge,Math.max(Math.abs(p.getX(i)),Math.abs(p.getZ(i))));
  expect(edge).toBeGreaterThan(6.5);
  mesh.geometry.dispose();
  mesh.material.dispose();
});
it('illumina il lago gradualmente e completa la festa alla vittoria',()=>{
  const start={ownership:{},round:1,phase:'roll' as const};
  expect(prosperity(start)).toBe(0);
  expect(prosperity({...start,round:7})).toBeGreaterThan(0);
  expect(prosperity({...start,phase:'gameOver'})).toBe(1);
});
it('saltare ripristina le caselle e chiudere rimuove la scena',()=>{
  const scene=new Scene(),tile=new Mesh();
  const lake=new Lake(scene,[tile]);
  lake.land(0);
  lake.skip();
  expect(tile.position.y).toBe(-.068);
  lake.dispose();
  expect(scene.children).toHaveLength(0);
});

it('riproduce la partita dei bot e spegne i fuochi dopo la vittoria',()=>{
  const original=currentBoard();
  setBoard('lago');
  const ctx={board,cards};
  const lake=new Lake(new Scene(),board.spaces.map(()=>new Mesh()));
  try{
    let state=createGame(['Anna','Bruno','Carla'].map(name=>({name,isBot:true})),ctx,{maxRounds:10},11);
    lake.update(null,state,true);
    for(let i=0;i<800 && state.phase!=='gameOver';i++){
      const before=state;
      state=applyAction(before,chooseBotAction(before,ctx),ctx);
      lake.update(before,state,true);
      lake.step(.1,.1,false,.8,'alta',[],state,false);
    }
    expect(state.phase).toBe('gameOver');
    expect(lake.active).toBe(true);
    lake.step(.1,7,false,1,'media',[],state,false);
    expect(lake.active).toBe(false);
  }finally{lake.dispose();setBoard(original);}
});
