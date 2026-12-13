import { expect, it } from 'vitest';
import { newGame, own } from './helpers';
import { highlights } from '../src/ui/atlas';
import { Kiosks } from '../src/ui/three/kiosks';
import { Dice3D } from '../src/ui/three/dice3d';
import { Scene, Vector3 } from 'three';

it('il montaggio dà priorità alle eliminazioni, in ordine cronologico',()=>{
  const frames=Array.from({length:9},(_,i)=>{
    const s=newGame();
    s.players[0].money=i*i;
    s.players[1].bankrupt=i>=1;
    return s;
  });
  expect(highlights(frames)).toEqual([1,5,6,7,8]);
  expect(highlights([frames[0]])).toEqual([]);
});

it('ricostruisce le botteghe anche tornando indietro',()=>{
  const scene=new Kiosks();
  const s=newGame();
  own(s,'periferia-2',1);
  scene.update(s);
  expect(scene.mesh.count).toBeGreaterThan(0);
  const active=scene.mesh.count;
  s.ownership['periferia-2'].mortgaged=true;
  scene.update(s);
  expect(scene.mesh.count).toBe(6); // serranda chiusa
  s.ownership['periferia-2'].mortgaged=false;
  scene.update(s);
  expect(scene.mesh.count).toBe(active);
  scene.update(newGame());
  expect(scene.mesh.count).toBe(0);
  scene.dispose();
});

it('separa i dadi su entrambi i binari fino alla posa finale',()=>{
  for(const at of [new Vector3(5,0,1),new Vector3(1,0,5)]){
    const scene=new Scene();
    const dice=new Dice3D(scene);
    dice.roll([3,5],at,10);
    for(let i=0;i<100;i++){
      dice.update(.01,1,false,i*.01);
      const [a,b]=scene.children;
      expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(.35);
    }
    expect(dice.rolling).toBe(false);
  }
});
