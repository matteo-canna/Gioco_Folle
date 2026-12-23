import {expect,it} from 'vitest';
import {LakeBudget} from '../src/ui/three/lake/performance';

it('Lago riduce progressivamente il carico e recupera solo con margine stabile',()=>{
  const b=new LakeBudget();
  expect(b.sample(10)).toBe(false);
  for(let i=0;i<60;i++)b.sample(1/60);
  expect(b.level).toBe(0);
  for(let i=0;i<40;i++)b.sample(.08);
  expect(b.level).toBe(3);
  const ratio=b.ratio(1920,1080,2,false);
  expect(1920*1080*ratio*ratio).toBeLessThanOrEqual(635501);
  for(let i=0;i<120;i++)b.sample(1/60);
  expect(b.level).toBe(3);
  for(let i=0;i<1000;i++)b.sample(1/60);
  expect(b.level).toBe(0);
  expect(b.ratio(1280,720,1,false)).toBe(1);
});

it('sui dispositivi lenti i nomi delle caselle restano leggibili',()=>{
  const b=new LakeBudget();
  b.level=3;
  expect(900*b.ratio(1440,900,1,false)).toBeGreaterThanOrEqual(560);
  expect(b.ratio(1280,620,.65,false)).toBe(.65);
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
import {drift,stats} from '../src/ui/three/lake/meter';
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

it('Ultra manuale mantiene dettagli e Retina anche dopo blocchi consecutivi',()=>{
  const b=new LakeBudget();
  for(let i=0;i<100;i++)b.sample(.04,true);
  expect(b.level).toBe(0);
  for(let i=0;i<3;i++)b.sample(.2,true);
  expect(b.level).toBe(0);
  expect(b.ratio(1280,692,2,true)).toBe(2);
  expect(b.ratio(1728,1117,2,true)).toBe(2);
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

import {LakeShadows} from '../src/ui/three/lake/shadows';
it('riutilizza le ombre immobili solo a sole stabile e ripristina le ombre dopo Ultra',()=>{
  const city=new T.Group(),scene=new T.Scene(),sun=new T.DirectionalLight();
  const house=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  const actor=new T.Mesh(new T.SphereGeometry(),new T.MeshStandardMaterial());
  actor.castShadow=house.castShadow=sun.castShadow=true;
  house.matrixAutoUpdate=false;
  scene.add(city,sun);city.add(house,actor);
  const cache=new LakeShadows(city,scene);
  let frames=0;
  const renderer={getRenderTarget:()=>null,setRenderTarget:()=>{},render:()=>frames++,shadowMap:{}} as unknown as T.WebGLRenderer;
  cache.update(renderer,sun,true);
  cache.update(renderer,sun,true);
  expect(frames).toBe(1);
  expect(house.castShadow).toBe(false);
  expect(actor.castShadow).toBe(true);
  sun.position.x+=1;
  cache.update(renderer,sun,true);
  expect(frames).toBe(2);
  cache.update(renderer,sun,false);
  expect(house.castShadow).toBe(true);
  cache.dispose();
  expect(scene.children.length).toBe(2);
});

import {Reflections} from '../src/ui/three/lake/reflections';
it('aggiorna i riflessi nel rettangolo visibile e invalida la copia in movimento',()=>{
  let renders=0;
  const renderer={getRenderTarget:()=>null,setRenderTarget:()=>{},render:()=>renders++} as unknown as T.WebGLRenderer;
  const camera=new T.PerspectiveCamera(52,1.8,.1,140);
  camera.position.set(0,12,16);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const r=new Reflections({});
  const step=(t:number)=>r.update(renderer,camera,vp,2000,1111,t);
  step(0);step(.2);step(.216);
  expect(renders).toBe(1);
  expect(r.uniforms.fade.value).toBeCloseTo(.48);
  expect(r.uniforms.area.value.z).toBeLessThan(1);
  step(.235);
  expect(renders).toBe(2);
  vp.elements[12]+=.1;
  step(.27);
  expect(r.uniforms.fade.value).toBe(-1);
  r.dispose();
});

import {FrameGate,powerSample} from '../src/ui/three/lake/timing';
it('sincronizza 60, 90, 120 e 144 Hz senza recuperi a raffica',()=>{
  for(const hz of [60,90,120,144]){
    const gate=new FrameGate();
    let frames=0;
    for(let i=0;i<hz*10;i++)if(gate.accept(1000*i/hz))frames++;
    expect(frames).toBe(600);
    expect(gate.accept(20000)).toBe(true);
    expect(gate.accept(20001)).toBe(false);
  }
});
it('non inventa limiti di potenza mancanti',()=>{
  expect(powerSample([2,20,40])).toEqual({thermal:'serious',speed:20,scheduler:40});
  expect(powerSample([-1,-1,-1])).toEqual({thermal:null,speed:null,scheduler:null});
});

it('confronta due minuti interi anche a frequenze diverse',()=>{
  expect(drift([16,17])).toBeNull();
  expect(drift([...Array(3000).fill(20),...Array(1500).fill(40)])).toEqual({first:50,last:25,dropPercent:50});
});

it('mantiene la trasformazione YXZ originale delle istanze',()=>{
  const b=batch(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);
  b.add(0xffffff,1,2,3,4,5,6,.71,-.43);
  const reference=new T.Object3D();
  reference.position.set(1,2,3);reference.scale.set(4,5,6);
  reference.rotation.set(0,.71,-.43,'YXZ');reference.updateMatrix();
  reference.matrix.elements.forEach((v,i)=>expect(b.mesh.instanceMatrix.array[i]).toBeCloseTo(v,5));
  b.dispose();
});
