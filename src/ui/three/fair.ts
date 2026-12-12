import * as T from 'three';
import type { EventId } from '../../engine/state';

// Un teatrino sulla cornice esterna. Il suo centro coincide con il quartiere attivo.
export class DistrictScene {
  readonly root = new T.Group();
  private parts = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:0.72}),96);
  private dummy = new T.Object3D();
  private tint = new T.Color();
  private kind?: EventId;
  private fixed = 0;

  constructor(){
    this.parts.castShadow = this.parts.receiveShadow = true;
    this.parts.frustumCulled = false;
    this.root.add(this.parts);
    this.root.visible=false;
  }

  private block(c:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0) {
    this.dummy.position.set(x,y,z);
    this.dummy.rotation.set(0,0,angle);
    this.dummy.scale.set(w,h,d);
    this.dummy.updateMatrix();
    this.parts.setMatrixAt(this.parts.count,this.dummy.matrix);
    this.parts.setColorAt(this.parts.count++,this.tint.setHex(c));
  }

  show(id?:EventId){
    this.root.visible=!!id;
    if(this.kind===id) return;
    this.kind=id;
    if(!id) return;
    this.parts.count=0;
    const wood=0x8e482c,cream=0xffefca, amber=0xffad21;
    this.block(0x273b4b,0,0.023,0,1.04,0.046,0.4);
    if(id==='lavori'||id==='manutenzione'){
      for(const x of [-0.38,0.38]){
        for(const y of [0.09,0.16]) this.block(cream,x,y,0.13,0.21,0.045,0.034);
        for(const s of [-1,1]) {
          this.block(wood,x+s*0.075,0.11,0.1,0.022,0.17,0.03);
          for(const y of [0.09,0.16]) this.block(0xed5423,x+s*0.05,y,0.15,0.045,0.046,0.01,-0.35);
        }
      }
      if(id==='lavori'){
        for(const x of [-0.26,-0.16]) this.block(amber,x,0.32,-0.05,0.024,0.6,0.065);
        for(let i=0;i<6;i++) this.block(amber,-0.21,0.1+i*0.091,-0.05,0.135,0.018,0.036,i%2?0.76:-0.76);
        this.block(amber,0,0.63,-0.05,0.92,0.048,0.07);
        this.block(0x3c4656,-0.39,0.55,-0.05,0.13,0.12,0.12);
      }else{
        for(let j=0;j<5;j++) this.block(j%2?amber:wood,0.22,0.064+j*0.038,-0.09,0.32,0.034,0.1);
      }
    }else if(id==='mercatino'){
      for(const x of [-0.245,0.245]){
        this.block(wood,x,0.115,0,0.416,0.14,0.25);
        for(const s of [-1,1]) this.block(wood,x+s*0.187,0.25,-0.09,0.021,0.3,0.022);
        for(let i=-3;i<=3;i++){
          this.block(i%2?cream:x<0?0xc52c33:0x16876c,x+i*0.065,0.39-Math.abs(i)*0.018,0,0.067,0.032,0.34,-Math.sign(i)*0.27);
          this.block([0x85ae22,0xffac20,0xd53524][(i+3)%3],x+i*0.053,0.21,0.055,0.045,0.05,0.055,i);
        }
      }
    }else{
      for(const x of [-0.46,0.46]) this.block(wood,x,0.3,0,0.03,0.54,0.03);
      for(let j=-5;j<=5;j++){
        const y=0.46+0.004*j*j;
        this.block(wood,j*0.085,y,0,0.094,0.009,0.01,0.095*j);
        this.block([0xe74353,amber,0x2fbeb1,cream][(j+5)%4],j*0.085,y-0.052,0,0.057,0.09,0.04);
      }
    }
    for(const s of [-1,1]){
      const x=s*0.115;
      this.block(0x20324b,x,0.088,0.13,0.044,0.084,0.042);
      this.block(s<0?0x307cab:0xdb4647,x,0.155,0.13,0.072,0.078,0.058);
      this.block(0xffbe86,x,0.225,0.13,0.059,0.06,0.06);
      this.block(id==='festa'?0x73371e:amber,x,0.264,0.13,0.078,0.027,0.077);
    }
    this.fixed=this.parts.count;
    this.tick(0);
    this.parts.instanceMatrix.needsUpdate=true;
    if(this.parts.instanceColor) this.parts.instanceColor.needsUpdate=true;
  }

  tick(time:number){
    if(this.kind!=='lavori') return;
    this.parts.count=this.fixed;
    const h=0.22+Math.sin(time*1.35)*0.105;
    this.block(0x263542,0.27,0.61-h/2,-0.05,0.012,h,0.012);
    this.block(0xaf6642,0.27,0.56-h,-0.05,0.17,0.1,0.13);
    this.parts.instanceMatrix.needsUpdate=true;
  }

  dispose(){
    this.parts.geometry.dispose();
    this.parts.material.dispose();
    this.parts.dispose();
  }
}
