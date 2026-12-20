import {expect,it} from 'vitest';
import {LakeBudget} from '../src/ui/three/lake/performance';

it('Lago riduce progressivamente il carico e recupera solo con margine stabile',()=>{
  const b=new LakeBudget();
  expect(b.sample(10)).toBe(false);
  for(let i=0;i<60;i++)b.sample(1/60);
  expect(b.level).toBe(0);
  for(let i=0;i<40;i++)b.sample(.08);
  expect(b.level).toBe(3);
  const ratio=b.ratio(1920,1080,2,true);
  expect(1920*1080*ratio*ratio).toBeLessThanOrEqual(930001);
  for(let i=0;i<120;i++)b.sample(1/60);
  expect(b.level).toBe(3);
  for(let i=0;i<1000;i++)b.sample(1/60);
  expect(b.level).toBe(0);
  expect(b.ratio(1280,720,1,false)).toBe(1);
});

it('salvaguarda anche il rendering con fotogrammi sopra un secondo',()=>{
  const b=new LakeBudget();
  expect(b.sample(2)).toBe(false);
  expect(b.sample(1.3)).toBe(false);
  expect(b.sample(1.1)).toBe(true);
  expect(b.level).toBe(3);
});

import * as T from 'three';
import {LakeRims} from '../src/ui/three/lake/performance';
import {stats} from '../src/ui/three/lake/meter';
import {batch} from '../src/ui/three/lake/lake';

it('misura anche i blocchi e il percentile senza riordinare i campioni',()=>{
  const frames=[80,20,20];
  expect(stats(frames)).toMatchObject({fps:25,p95:80,over50:1,meanMs:40});
  expect(frames[0]).toBe(80);
  expect(stats([]).fps).toBe(0);
});

it('i bordi condivisi seguono la pressione della casella senza riscrivere le altre',()=>{
  const geo=new T.BoxGeometry().toNonIndexed();
  geo.clearGroups();geo.addGroup(0,12,0);geo.addGroup(12,6,1);geo.addGroup(18,18,0);
  const gold=new T.MeshStandardMaterial();
  const tiles=[0,1].map(()=>new T.Mesh(geo,[gold,new T.MeshStandardMaterial()]));
  const rims=new LakeRims(tiles);
  expect(rims.mesh.geometry.index?.count).toBe(30);
  const a=rims.mesh.instanceMatrix;
  a.clearUpdateRanges();
  rims.sync();
  expect(a.updateRanges.length).toBe(0);
  tiles[1].position.y=-.09;
  rims.sync();
  expect(a.updateRanges).toEqual([{start:16,count:16}]);
  expect(a.array[29]).toBeCloseTo(-.09);
  rims.dispose();
});

it('evita trasferimenti identici lasciando invariata la tinta quando un attore si sposta',()=>{
  const b=batch(new T.BoxGeometry(),new T.MeshBasicMaterial(),3);
  const step=(x:number)=>{
    b.mesh.count=0;
    b.add(0xff0101,x,0,0,1,1,1);
    b.finish();
  };
  step(1);
  const m=b.mesh.instanceMatrix,c=b.mesh.instanceColor!;
  const v=m.version,w=c.version;
  step(1);
  expect(m.version).toBe(v);
  step(2);
  expect(m.version).toBe(v+1);
  expect(c.version).toBe(w);
  b.dispose();
});

it('Ultra conserva la risoluzione nei picchi brevi e interviene in caso di blocco persistente',()=>{
  const b=new LakeBudget();
  for(let i=0;i<100;i++)b.sample(.04,true);
  expect(b.level).toBe(0);
  for(let i=0;i<3;i++)b.sample(.2,true);
  expect(b.level).toBe(3);
});

import {mergeStatic} from '../src/ui/three/city';
import {BurstFX} from '../src/ui/three/effects';

it('conserva i colori dei due edifici nella stessa geometria del Lago',()=>{
  const group=new T.Group();
  for(const color of [0xff0000,0x0000ff])
    group.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color})));
  mergeStatic(group,new Set(),new Set(),true);
  expect(group.children.length).toBe(1);
  const mesh=group.children[0] as T.Mesh;
  const colors=mesh.geometry.attributes.color;
  expect(colors.getX(0)).toBe(1);
  expect(colors.getZ(colors.count-1)).toBe(1);
});

it('ricicla le particelle dopo un effetto completo e dopo il salto',()=>{
  const fx=new BurstFX();
  fx.prepare({compile:()=>new Set()} as unknown as T.WebGLRenderer,new T.Camera(),new T.Scene());
  const point=new T.Vector3();
  fx.burstCoins(point,1);
  const mesh=fx.group.children[0];
  fx.update(20);
  expect(fx.active).toBe(false);
  fx.burstCoins(point,1);
  expect(fx.group.children[0]).toBe(mesh);
  fx.clear();
  expect(fx.group.children).toHaveLength(0);
});
