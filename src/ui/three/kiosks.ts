import * as T from 'three';
import { board,currentBoard } from '../../data';
import type { GameState } from '../../engine';
import { playerColor } from '../characters';
import { spaceCenter, textRotation } from './layout';

// Le botteghe sulla cornice seguono il proprietario e spariscono durante i lavori.
export class Kiosks {
  readonly mesh = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),board.spaces.length*40);
  private anchor=new T.Object3D();
  private block=new T.Object3D();
  private tint=new T.Color();

  constructor(){
    // Prepara l’attributo prima della prima compilazione, anche a tavolo vuoto.
    this.mesh.setColorAt(0, this.tint);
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
      if(!own || s.type!=='property' || state.event?.group===s.group) return;
      this.anchor.position.copy(spaceCenter(i)).setY(-.04);
      this.anchor.rotation.y=textRotation(i);
      this.anchor.translateZ(.87);
      this.anchor.updateMatrix();
      const color=playerColor(state.players[own.owner]);
      if(own.mortgaged){
        add('#58626a',0,.12,0,.4,.24,.21);
        for(let j=0;j<4;j++)add('#9aa5a9',0,.04+.053*j,.111,.34,.036,.012);
        add('#a63229',0,.255,0,.44,.03,.24);
        return;
      }
      const tier=Math.min(3,Math.ceil(own.houses/2)+(own.houses===4?1:0));
      const alpine=currentBoard()==='alpi', island=currentBoard()==='venti';
      const wall=alpine?'#996044':island?'#fff9e7':'#fcc889';
      const roof=alpine?'#e7f2ff':island?'#206db5':'#b44432';
      for(let f=0;f<tier;f++){
        const h=.425+f*.132;
        add(wall,0,h,-.025,.365-.04*f,.137,.188);
        for(const x of [-.077,.077]) add('#2c4551',x,h,.074,.054,.072,.016);
        add(color,0,h-.049,.085,.29,.021,.054);
      }
      if(tier){
        const h=.37+tier*.132;
        for(let j=0;j<(island?1:alpine?5:3);j++)
          add(roof,0,h+j*.022,-.025,.44-.06*j,.025,.26-.041*j);
        if(tier===3)add(roof,.115,h+.056,0,.048,.155,.05);
      }
      add('#723c23',0,.055,0,.4,.11,.21);
      add('#fbd498',0,.12,0,.44,.03,.24);
      for(const x of [-.18,.18]) add('#663e30',x,.19,0,.026,.29,.03);
      for(let j=0;j<7;j++) add(j%2 ? '#fff6db' : color,(j-3)*.064,.34,0,.064,.05,.29);
      for(let j=0;j<Math.min(5,own.houses);j++) add(j%2 ? '#f5ae22' : '#dc4433',(j-2)*.068,.16,.03,.06,.06,.07);
      if(own.houses>=3){
        add('#ffdf84',0,.254,.103,.25,.12,.04);
        add(color,0,.254,.128,.18,.06,.02);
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
