import * as T from 'three';
import {streets} from '../landscape';
import type {Terrain} from '../diorama';
import type {batch} from './lake';

type Parts=ReturnType<typeof batch>;
const white=0xffeed4,red=0xe64532,gold=0xffbb39,ink=0x203649,green=0x287459;
export const season=(round:number)=>Math.floor(Math.max(0,round-1)/4)%4;
export const festival=(round:number)=>round%6===5;
export const lightning=(t:number)=>Math.max(0,1-Math.abs(t%13-4)*4);
const roads=streets('lago').slice(0,8);
// Campionamento ad arco costante, condiviso fra le partite.
const steps=512;
const paths=roads.map(road=>road.getSpacedPoints(steps));
const occupied=roads.map(()=>new T.Vector3());
const stops=new WeakMap<Terrain,ReturnType<typeof roadside>>();
function roadside(terrain:Terrain){
  return roads.map(road=>{
    const v=road.getPointAt(.48),h=terrain.heightAt(v.x,v.z);
    const stems:T.Vector3[]=[];
    for(let j=0;j<6;j++){
      const x=v.x+.19+j*.038,z=v.z+.18;
      if(!terrain.isWater(x,z))stems.push(new T.Vector3(x,terrain.heightAt(x,z),z));
    }
    return {v,h,stems};
  });
}
const hills=Array.from({length:42},(_,i)=>{
  const angle=i*2.4,r=i%2?14:19;
  const x=Math.cos(angle)*r,z=Math.sin(angle)*r;
  return {angle,x,z,bounds:new T.Sphere(new T.Vector3(x,0,z),6),h:1.6+1.4*Math.sin(i*37)+(i%2?0:1.6)};
});
function conflict(p:T.Vector3,count:number){
  for(let i=0;i<count;i++)if(occupied[i].distanceToSquared(p)<.12)return true;
  return false;
}
const point=new T.Vector3(),dir=new T.Vector3();
const palette=[0xff99b2,0x77ae42,0xd46629,0xe5faff];
type Prefix=ReturnType<Parts['prefix']>;
const horizon=new WeakMap<Parts,{key:number,a:Prefix,l:Prefix,o:Prefix}>();
export function invalidateHills(a:Parts){horizon.delete(a);}
export function village(a:Parts,l:Parts,o:Parts,t:number,round:number,night:number,rain:boolean,
  still:boolean,terrain:Terrain,boats:T.Object3D[],phase:number,frustum?:T.Frustum){
  const s=season(round),leaf=palette[s],wind=Math.sin(t*1.7);
  const dawn=Math.max(0,1-Math.abs(phase-3)),sunset=Math.max(0,1-Math.abs(phase-1));
  // Fondale a due distanze e piccoli borghi in quota.
  // I primi slot dei tre buffer rimangono sulla GPU finché il fondale è invariato.
  let mask=0;
  for(let i=0;i<hills.length;i++)if(!frustum||frustum.intersectsSphere(hills[i].bounds))mask+=2**i;
  const key=mask*8+s+(night>.6?4:0),saved=horizon.get(a);
  if(saved?.key===key){
    a.reuse(saved.a);l.reuse(saved.l);o.reuse(saved.o);
  }else{
    for(let i=0;i<42;i++){
      if(Math.floor(mask/2**i)%2===0)continue;
      const {angle,x,z,h}=hills[i];
      o.add(i%2?0x489581:0x7584a3,x,-1,z,3,h,3,angle);
      if(s===3||h>4)o.add(0xe5effc,x,h*.68-1,z,1.58,h*.36,1.58,angle);
      if(i%2 && h>1){
        a.add(white,x,h-.97,z,.42,.45,.4);
        a.add(red,x,h-.71,z,.5,.1,.49);
      }
      if(night>.6)l.add(white,x*.77,3+Math.sin(i*3.1),z*.77,.028,.028,.028);
    }
    horizon.set(a,{key,a:a.prefix(),l:l.prefix(),o:o.prefix()});
  }
  if(night>.55){
    l.add(0xfff0ce,-4,3.8,-10,.65,.65,.65);
    for(let i=0;i<7;i++)l.add(white,1+i*.39,3.3+.32*Math.sin(i*1.2),-10,.052,.052,.052);
  }else if(dawn+sunset>.15){
    l.add(dawn>sunset?0xffefbb:0xff7858,4,1.6+2*(1-dawn-sunset),-11,.66,.66,.66);
  }
  let count=0;
  let verge=stops.get(terrain);
  if(!verge){verge=roadside(terrain);stops.set(terrain,verge);}
  for(let i=0;i<roads.length;i++){
    const road=roads[i];
    const u=(t/(18+i)+i*.213)%1;
    // Le fermate centrali sui due sensi di marcia sono sfalsate.
    const leg=u<.5?u*2:2-2*u;
    const k=leg<.43?leg/.86:leg<.57?.5:1-(1-leg)/.86;
    const path=paths[i],f=k*steps,j=Math.min(steps-1,Math.floor(f));
    const p=point.lerpVectors(path[j],path[j+1],f-j);
    const d=dir.subVectors(path[Math.min(steps,j+2)],path[Math.max(0,j-1)]);
    const yaw=Math.atan2(-d.z,d.x)+(u>.5?Math.PI:0);
    if(terrain.isWater(p.x,p.z))continue;
    // Precedenza al mezzo già sulla giunzione. Il secondo resta sul suo ramo.
    if(conflict(p,count)){
      const hold=road.getPointAt(k<.5?.16:.84,point);
      if(conflict(hold,count))continue;
    }
    occupied[count++].copy(p);
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const x=p.x,z=p.z,y=terrain.heightAt(x,z)+.045;
    const part=(c:number,dx:number,dy:number,w:number,h:number,b:number)=>
      a.add(c,x+dx*cos,y+dy,z-dx*sin,w,h,b,yaw);
    const bus=i===4,bike=i===2||i===6;
    if(i===3){
      part(0x9a592f,0,.03,.13,.06,.05);
      part(0xab6438,.065,.078,.055,.06,.054);
      part(ink,-.06,.08,.019,.08,.02);
      part(green,-.22,.07,.07,.16,.07);
      part(white,-.22,.18,.07,.07,.07);
    }else{
      const length=bus?.36:bike?.14:.21;
      part(bus?red:bike?ink:gold,0,.04,length,.064,bike?.02:.115);
      part(bike?red:ink,0,.104,length*.76,.066,bike?.044:.1);
      part(white,0,.144,bike?.056:length*.84,.025,bike?.056:.12);
      for(const sign of [-1,1])part(ink,sign*length*.34,0,.059,.059,bike?.025:.124);
      if(bike){
        part(i===6?red:green,0,.142,.061,.118,.053);
        part(white,0,.224,.073,.064,.066);
        part(ink,.055,.098,.013,.124,.021);
        if(i===6)part(0x429ead,-.04,.061,.107,.079,.049);
        else part(ink,.018*Math.sin(t*7),.051,.023,.067,.042);
      }
      if(bus)for(let j=-1;j<=1;j++)part(white,j*.074,.106,.01,.067,.107);
    }
    const {v,h,stems}=verge[i];
    if(rain)o.add(0x65b0cb,v.x,h+.008,v.z,.18,.009,.08,yaw);
    for(const {x:bx,y:by,z:bz} of stems){
      a.add(green,bx,by+.045,bz,.014,.1,.014,0,.22*wind);
      o.add(leaf,bx-.012*wind,by+.101,bz,.024,.021,.024);
    }
    const q=(t*.21+i*.37)%1;
    o.add(leaf,v.x+q*.5,h+.13+(1-q)*.65,v.z+.26*Math.sin(t+i),.039,.012,.021,t);
    if(s<2)for(const sign of [-1,1])o.add(i%2?gold:red,v.x+sign*.032,h+.4+.08*Math.sin(t+i),v.z,.036,.009,.041,0,sign*Math.sin(t*12));
  }
  for(const b of boats)if(b.visible && (b.userData.wakeSpeed??1)>.02)for(let j=0;j<10;j++){
    const u=(j+t*4)%10/10;
    for(const sign of [-1,1]){
      const x=b.position.x-Math.cos(b.rotation.y)*u*.6+sign*Math.sin(b.rotation.y)*u*.21;
      const z=b.position.z+Math.sin(b.rotation.y)*u*.6+sign*Math.cos(b.rotation.y)*u*.21;
      if(terrain.isWater(x,z))o.add(j%3?0xbdeff6:0xfffbe7,x,terrain.waterY(x,z)+.011,z,.061,.009,(.028+.009*Math.sin(t*4+j))*(1-u),b.rotation.y);
    }
  }
  // Il tratto centrale è libero dai moli.
  for(let i=0;i<4;i++){
    const x=.64*Math.sin(t*.32-i*.19),z=.26+.19*Math.cos(t*.32-i*.19),r=i?.043:.078;
    o.add(i?gold:white,x,.117,z,r,r*.75,r*.62);
    o.add(i?gold:green,x+r*.66,.12+r*.69,z,r*.52,r*.52,r*.52);
    a.add(gold,x+r*1.21,.12+r*.62,z,r*.52,.016,.027);
  }
  const jump=(t%8);
  if(jump<1&&!still)o.add(0xff9556,jump-.6,.11+.37*Math.sin(jump*Math.PI),-.32,.095,.044,.043,0,1.3-jump*2.6);
  const dive=t%83-31;
  if(dive>0&&dive<5){
    const y=.1+.43*Math.sin(dive*Math.PI/5);
    for(let i=0;i<6;i++)o.add(0x209d81,-.64-i*.09,y-i*.071,.03,.094,.111,.088);
    o.add(green,-.59,y,.03,.155,.095,.102);
    for(const d of [-1,1])o.add(white,-.56,y+.059,.03+d*.085,.027,.031,.023);
  }
  if(rain&&!still&&lightning(t)>0)for(let i=0;i<14;i++)
    l.add(0xf5ebff,3+.09*(i%2),.2+i*.25,-7,.025,.17,.025,0,i%2?.34:-.34);
  if(festival(round))for(let i=-3;i<=3;i++){
    const x=i*.82;
    a.add(0xad603d,x,.105,-5.91,.56,.26,.23);
    for(let j=-2;j<=2;j++)a.add(j%2?white:red,x+j*.124,.33,-5.91,.124,.065,.34);
    l.add(gold,x,.47+.04*Math.cos(i),-5.91,.051,.056,.051);
  }
}
