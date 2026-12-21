import {lakeTrain,railRadius,railSpeed} from '../src/ui/three/lake/railway';
import {it,expect} from 'vitest';
import * as T from 'three';
import {LakeProperties} from '../src/ui/three/lake/properties';
import {flyDrake,makeDrake} from '../src/ui/three/lake/flight';
import {mountainSky,waterfalls} from '../src/ui/three/lake/horizon';

it('Lago · condivide la geometria e conserva posizione, comparsa a strati e vendita',()=>{
  const scene=new T.Scene();
  const plots=[new T.Group(),new T.Group()];
  scene.add(...plots);
  plots[1].position.set(3,0,2);
  const props=new LakeProperties(scene,plots);
  let made=0;
  const make=()=>{
    made++;
    const root=new T.Group();
    const roof=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
    roof.position.set(0,.35,.1);roof.castShadow=true;
    root.add(roof);
    return root;
  };
  plots.forEach((g,i)=>{
    const house=props.create('house0','red',make);
    house.rotation.y=i*Math.PI/2;
    g.add(house);
  });
  props.sync();
  const result=scene.children.filter(m=>m instanceof T.InstancedMesh);
  expect(made).toBe(1);
  expect(result).toHaveLength(1);
  const mesh=result[0];
  expect(mesh.count).toBe(2);
  expect(mesh.castShadow).toBe(true);
  const m=new T.Matrix4();
  mesh.getMatrixAt(1,m);
  expect(m.elements[12]).toBeCloseTo(3.1);
  expect(m.elements[13]).toBeCloseTo(.35);
  expect(m.elements[14]).toBeCloseTo(2);
  const version=mesh.instanceMatrix.version;
  props.sync();
  expect(mesh.instanceMatrix.version).toBe(version);
  plots[1].children[0].children[0].visible=false;
  props.dirty=true;props.sync();
  expect(mesh.count).toBe(1);
  plots[0].clear();props.dirty=true;props.sync();
  expect(mesh.visible).toBe(false);
  props.dispose();
  expect(scene.children).toEqual(plots);
});

it('Lago · il drago chiude il volo, il panorama libera la texture e le cascate restano fuori dalle caselle',()=>{
  const seconds={value:0},dark={value:0};
  const dragon=makeDrake(seconds),sky=mountainSky(dark),falls=waterfalls(seconds,dark);
  flyDrake(dragon,0);
  const start=dragon.position.clone();
  flyDrake(dragon,Math.PI/.22);
  expect(dragon.position.distanceTo(start)).toBeGreaterThan(5);
  flyDrake(dragon,2*Math.PI/.22);
  expect(dragon.position.distanceTo(start)).toBeLessThan(1e-5);
  expect(dragon.geometry.attributes.wing.count).toBe(dragon.geometry.attributes.position.count);
  const points=falls.geometry.attributes.position;
  let min=Infinity;
  for(let i=0;i<points.count;i++)min=Math.min(min,Math.hypot(points.getX(i),points.getZ(i)));
  expect(min).toBeGreaterThan(8);
  let disposed=false;
  sky.material.uniforms.ridge.value.addEventListener('dispose',()=>disposed=true);
  for(const m of [dragon,sky,falls]){m.geometry.dispose();m.material.dispose()}
  expect(disposed).toBe(true);
});

it('Lago · treno e ruote rimangono nel corridoio ferroviario durante il giro',()=>{
  const train=lakeTrain({value:0});
  const p=train.geometry.attributes.position, axle=train.geometry.attributes.axle;
  let deviation=0,spokes=0;
  for(let i=0;i<p.count;i++){
    deviation=Math.max(deviation,Math.abs(Math.hypot(p.getX(i),p.getZ(i))-railRadius));
    if(axle.getZ(i)>0)spokes++;
  }
  expect(deviation).toBeLessThan(.13);
  expect(spokes).toBeGreaterThan(0);
  expect(2*Math.PI/railSpeed).toBeGreaterThan(18);
  train.geometry.dispose();
  train.material.dispose();
});
