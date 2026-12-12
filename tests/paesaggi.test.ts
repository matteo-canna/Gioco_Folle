import { expect, it } from 'vitest';
import * as T from 'three';
import { DistrictScene } from '../src/ui/three/fair';
import { gardens } from '../src/ui/three/gardens';
import { CameraRig } from '../src/ui/three/camera';
import { Terrain,dioramaData,waterMesh,artX } from '../src/ui/three/diorama';
import { streets,alpineRiver } from '../src/ui/three/landscape';

it.each(['lago','alpi','venti'])('giardini sulla terraferma di %s',id=>{
  const t=new Terrain(dioramaData(id)!);
  if(id==='alpi') alpineRiver(t);
  const scene=gardens(t,id,streets(id));
  expect(scene.children).toHaveLength(2);
  for(const item of scene.children){
    const m=item as T.InstancedMesh;
    expect(m.count).toBeGreaterThan(0);
    expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
    const matrix=new T.Matrix4();
    let flooded=0;
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,matrix);
      if(t.isWater(matrix.elements[12],matrix.elements[14])) flooded++;
    }
    expect(flooded).toBe(0);
  }
});
it('i quattro eventi si alternano senza accumulare oggetti',()=>{
  const fair=new DistrictScene();
  for(const id of ['festa','mercatino','lavori','manutenzione','lavori'] as const){
    fair.show(id);
    const mesh=fair.root.children[0] as T.InstancedMesh;
    const count=mesh.count;
    fair.tick(4);
    expect(mesh.count).toBe(count);
    expect(count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
  }
  fair.show();
  expect(fair.root.visible).toBe(false);
  fair.dispose();
});
it('la vista cinema si ferma con movimento ridotto',()=>{
  const camera=new T.PerspectiveCamera();
  const rig=new CameraRig(camera);
  rig.resize(1280,720);
  rig.cinema=true;
  rig.update(0,null,true);
  const start=camera.position.clone();
  rig.update(1,null,true);
  expect(camera.position.equals(start)).toBe(true);
  rig.update(1,null,false);
  expect(camera.position.equals(start)).toBe(false);
});

it('il ponte di legno attraversa il torrente tra due rive asciutte',()=>{
  const t=new Terrain(dioramaData('alpi')!);
  alpineRiver(t);
  expect(t.isWater(artX(530),artX(672))).toBe(false);
  expect(t.isWater(artX(580),artX(650))).toBe(true);
  expect(t.isWater(artX(630),artX(627))).toBe(false);
  const surface=waterMesh(t,new T.MeshBasicMaterial());
  expect(surface.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
});
