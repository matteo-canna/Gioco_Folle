import * as T from 'three';
import { board } from '../../data';
import type { GameState } from '../../engine';
import { playerColor } from '../characters';
import { spaceCenter, textRotation } from './layout';

// Le botteghe sulla cornice seguono il proprietario e spariscono durante i lavori.
export class Kiosks {
  readonly mesh = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),board.spaces.length*20);
  private anchor=new T.Object3D();
  private block=new T.Object3D();
  private tint=new T.Color();

  constructor(){
    this.mesh.count=0;
    this.mesh.frustumCulled=false;
    this.mesh.castShadow=true;
  }

  update(state:GameState){
    const mesh=this.mesh;
    mesh.count=0;
    const add=(color:string,x:number,y:number,z:number,w:number,h:number,d:number)=>{
      this.block.position.set(x,y,z);
      this.block.scale.set(w,h,d);
      this.block.updateMatrix();
      mesh.setMatrixAt(mesh.count,this.block.matrix.premultiply(this.anchor.matrix));
      mesh.setColorAt(mesh.count++,this.tint.set(color));
    };
    board.spaces.forEach((s,i)=>{
      const own=state.ownership[s.id];
      if(!own || own.mortgaged || s.type!=='property' || state.event?.group===s.group) return;
      this.anchor.position.copy(spaceCenter(i)).setY(-.04);
      this.anchor.rotation.y=textRotation(i);
      this.anchor.translateZ(.87);
      this.anchor.updateMatrix();
      const color=playerColor(state.players[own.owner]);
      add('#723c23',0,.055,0,.4,.11,.21);
      add('#fbd498',0,.12,0,.44,.03,.24);
      for(const x of [-.18,.18]) add('#663e30',x,.19,0,.026,.29,.03);
      for(let j=0;j<7;j++) add(j%2 ? '#fff6db' : color,(j-3)*.064,.34,0,.064,.05,.29);
      for(let j=0;j<Math.min(5,own.houses);j++) add(j%2 ? '#f5ae22' : '#dc4433',(j-2)*.068,.16,.03,.06,.06,.07);
      if(own.houses>=3){
        add('#ffdf84',0,.42,0,.25,.12,.04);
        add(color,0,.42,.025,.18,.06,.02);
      }
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  }

  dispose(){
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
