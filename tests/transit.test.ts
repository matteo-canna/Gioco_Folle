import {expect,it} from 'vitest';
import * as T from 'three';
import {Terrain,dioramaData,artX} from '../src/ui/three/diorama';
import {crossing,lakeRoutes,railPath,windPhase} from '../src/ui/three/transit';

it('il perimetro degli scafi resta in acqua e il pontile si apre solo a battello fermo',()=>{
  const t=new Terrain(dioramaData('lago')!);
  for(const [i,pts] of lakeRoutes.entries()){
    const curve=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(artX(x),0,artX(z))),true);
    const dry=curve.getSpacedPoints(1000).filter((p,j)=>{
      const d=curve.getTangentAt(j/1000);
      for(const a of [-1,0,1])for(const b of [-1,0,1]){
        const x=a*(i?.18:.213),z=b*(i?.069:.073);
        if(!t.isWater(p.x+x*d.x-z*d.z,p.z+x*d.z+z*d.x))return true;
      }
      return false;
    });
    expect(dry).toEqual([]);
  }
  for(let i=0;i<1200;i++){
    const c=crossing(i*.1,48,8);
    if(c.ramp>0)expect(c.speed).toBe(0);
    expect(windPhase(i+.1)).toBeGreaterThan(windPhase(i));
  }
});

it('i vagoni restano distinti anche in curva',()=>{
  const rail=railPath(new Terrain(dioramaData('alpi')!));
  const l=rail.getLength();
  for(let i=0;i<100;i++){
    const d=.16+(l-.66)*i/100;
    const gap=rail.getPointAt(d/l).distanceTo(rail.getPointAt((d+.342)/l));
    expect(gap).toBeGreaterThan(.30);
    expect(gap).toBeLessThan(.36);
  }
});
