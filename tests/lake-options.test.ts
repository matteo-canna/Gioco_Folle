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
it('Lago · dopo un refresh perso evita il recupero a 16 ms',()=>{
  const gate=new FrameGate();
  expect([0,50,66.67,83.33,100,116.67].filter(ms=>gate.accept(ms,30))).toEqual([0,50,83.33,116.67]);
  expect(gate.accept(133.33,60)).toBe(true);
  gate.reset();
  expect(gate.accept(134,30)).toBe(true);
});
it('Lago · 30 FPS a diverse frequenze di aggiornamento',()=>{
  for(const hz of [60,90,120,144]){
    const gate=new FrameGate();
    let count=0;
    for(let i=0;i<10*hz;i++)if(gate.accept(i*1000/hz,30))count++;
    expect(count).toBe(300);
  }
});
