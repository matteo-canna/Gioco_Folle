import {expect,it} from 'vitest';
import {BoxGeometry,MeshBasicMaterial,Scene,Vector3} from 'three';
import {Lake,batch} from '../src/ui/three/lake/lake';
import {season,village,festival,lightning} from '../src/ui/three/lake/life';
import {Terrain,dioramaData} from '../src/ui/three/diorama';

it('il calendario locale copre le quattro stagioni e riparte a primavera',()=>{
  expect([1,4,5,9,13,17].map(season)).toEqual([0,0,1,2,3,0]);
  expect([4,5,6,11].map(festival)).toEqual([false,true,false,true]);
  expect([0,4,5,17].map(lightning)).toEqual([0,1,0,1]);
});
it('la mongolfiera crea un effetto interrompibile',()=>{
  const lake=new Lake(new Scene(),[]);
  lake.pop(new Vector3(1,2,3));
  expect(lake.active).toBe(true);
  lake.skip();
  expect(lake.active).toBe(false);
  lake.dispose();
});
it('mantiene geometrie finite su tutti i percorsi, con temporale e animali',()=>{
  const terrain=new Terrain(dioramaData('lago')!);
  const parts=[900,580,420].map(n=>batch(new BoxGeometry(),new MeshBasicMaterial(),n));
  const [a,l,o]=parts;
  try{
    for(const t of [0,4,8.5,17,33,48,96]){
      for(const b of parts)b.mesh.count=0;
      village(a,l,o,t,Math.floor(t)+1,t===17?1:0,true,false,terrain,[],t%4);
      for(const b of parts){
        expect(b.mesh.count).toBeLessThan(b.mesh.instanceMatrix.count);
        expect(b.mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      }
    }
  }finally{for(const b of parts)b.dispose();}
});
