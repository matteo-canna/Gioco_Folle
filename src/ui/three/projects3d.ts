import * as T from 'three';
import type { ProjectState } from '../../contracts/cycle2';
import { sites } from '../projectArt';
import { artX,type Terrain } from './diorama';

// Un solo lotto di istanze anche per i tre cantieri ultimati.
export class Projects3D {
  readonly mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.72}),256);
  private signature='';
  constructor(){
    this.mesh.count=0;
    this.mesh.frustumCulled=false;
    this.mesh.receiveShadow=this.mesh.castShadow=true;
  }
  update(projects:ProjectState[],terrain:Terrain){
    const key=projects.map(p=>p.id+'/'+p.stage).join('|');
    if(key===this.signature)return;
    this.signature=key;
    const mesh=this.mesh;
    mesh.count=0;
    const anchor=new T.Object3D(),block=new T.Object3D(),color=new T.Color();
    const add=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0)=>{
      block.position.set(x,y,z);
      block.scale.set(w,h,d);
      block.rotation.z=r;
      block.updateMatrix();
      mesh.setMatrixAt(mesh.count,block.matrix.premultiply(anchor.matrix));
      mesh.setColorAt(mesh.count++,color.setHex(c));
    };
    for(const p of projects){
      const [px,py,a]=sites[p.id];
      const x=artX(px),z=artX(py);
      anchor.position.set(x,terrain.isWater(x,z)?terrain.waterY(x,z):terrain.heightAt(x,z),z);
      anchor.rotation.y=a;
      anchor.updateMatrix();
      const oak=0x875338, limestone=0xffefd0,green=0x588047,gold=0xffbd3d,red=0xc7482e,blue=0x246893;
      const stage=p.stage;
      if(p.id==='venti-faro'){
        for(let i=0;i<stage*5;i++){
          const a=i*Math.PI*2/15;
          add(i%2?limestone:blue,.245*Math.cos(a),.04,.245*Math.sin(a),.09,.12,.08);
        }
      } else if(p.id==='venti-terrazze'){
        for(let j=0;j<stage;j++){
          for(let k=0;k<4;k++)add(limestone,0,(j*4+k)*.018,-(j*4+k)*.05,.44,.042,.055);
          for(const s of [-1,1]) add(green,s*.185,j*.072+.077,-j*.2-.13,.094,.093,.083);
        }
      } else if(p.id==='lago-pontile'||p.id==='venti-darsena'){
        for(let i=0;i<stage*4;i++){
          add(oak,-.18-i*.042,.066,0,.039,.037,.27);
          if(i%4===0)for(const s of [-1,1])add(limestone,-.18-i*.042,.04,s*.12,.028,.24,.028);
        }
      } else if(p.id==='alpi-viadotto'||p.id==='lago-lungolago'){
        for(let j=0;j<stage*3;j++){
          const pos=j*.09-.32;
          add(limestone,.19,.04,pos,.139,.04,.091);
          for(const s of [-1,1])add(oak,.19+s*.056,.086,pos,.013,.012,.09);
          add(oak,.246,.063,pos,.012,.056,.014);
        }
      } else if(stage){
        const hut=p.id==='alpi-rifugio';
        add(hut?oak:limestone,0,.068,0,.44,.14,.26);
        for(const s of [-1,1])add(oak,s*.194,.187,0,.022,.19,.024);
        if(stage>=2){
          for(let j=0;j<7;j++)add(hut?0xeaf5ff:j%2?red:limestone,(j-3)*.07,.293,0,.07,.037,.34);
          add(blue,0,.216,0,.34,.073,.064);
        }
        if(stage>=3)for(const s of [-1,1])add(gold,s*.117,.217,.037,.055,.05,.024);
      }
      if(stage<3){
        add(oak,.28,.09,.13,.017,.19,.018);
        add(gold,.28,.175,.13,.117,.062,.025);
      }
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
