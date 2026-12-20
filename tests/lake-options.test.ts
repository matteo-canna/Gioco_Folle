import {it,expect} from 'vitest';
import {FrameGate} from '../src/ui/three/lake/timing';
import {changeLake,lakePrefs} from '../src/ui/lakePrefs';
it('Lago · cadenza su display a 60 Hz',()=>{
 for(const cap of [0,30,45,60]){
  const gate=new FrameGate();
  expect(Array.from({length:60},(_,i)=>gate.accept(i*1000/60,cap)).filter(Boolean)).toHaveLength(cap||60);
 }
});
it('Lago · ignora valori corrotti',()=>{
 for(const v of [22,NaN,Infinity,-1])changeLake('fps',v,false);
 expect(lakePrefs.fps).toBe(60);
});
