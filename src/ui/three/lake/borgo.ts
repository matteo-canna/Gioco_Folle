import * as T from 'three';
import type {batch} from './lake';
type Parts=ReturnType<typeof batch>;
const stone=0xffeed4, lake=0x5eceef, gold=0xffb836, red=0xcf3020, dark=0x21363a;
const p=new T.Vector3();

// Tutti i piccoli elementi mobili usano le stesse geometrie istanziate del lungolago.
export function borgo(frames:T.Matrix4[],a:Parts,o:Parts,l:Parts,t:number,night:number,party:boolean,near:boolean,visible?:boolean[]){
  for(const [i,frame] of frames.entries()){
    if(visible && !visible[i])continue;
    const yaw=i*Math.PI/2+.09*(i-1.5);
    function draw(parts:Parts,c:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0){
      p.set(x,y,z).applyMatrix4(frame);
      parts.add(c,p.x,p.y,p.z,w,h,d,yaw,angle);
    }
    if(i===0){
      const now=new Date();
      const minutes=now.getMinutes(),hours=now.getHours()+minutes/60;
      for(const [angle,r] of [[minutes*Math.PI/30,.17],[hours*Math.PI/6,.115]]){
        draw(a,dark,Math.sin(angle)*r/2,2.57+Math.cos(angle)*r/2,3.126,.028,r,.026,-angle);
      }
      const swing=.45*Math.sin(t*5)*Math.max(0,Math.cos(t*.32))**8;
      draw(o,gold,.12*Math.sin(swing),3.02,3.09,.12,.143,.087,swing);
      draw(a,gold,.18*Math.sin(swing),2.93,3.09,.29,.035,.16,swing);
      for(let j=0;j<20;j++){
        const u=(t*1.6+j*.151)%1;
        draw(o,lake,Math.cos(j)*u*.36,1.93+.47*Math.sin(u*Math.PI)-u*.34,2.62+Math.sin(j)*u*.36,.026,.049,.026);
      }
    }else if(i===1){
      const u=.5+.485*Math.sin(t*.31);
      const z=2.2+2.66*u,y=1.24+1.46*u;
      draw(a,red,0,y,z,.49,.39,.49);
      draw(a,stone,0,y+.224,z,.54,.06,.55);
      for(const x of [-.12,.12])draw(a,night>.5?gold:dark,x,y+.05,z-.25,.185,.18,.021);
    }else if(i===2){
      for(const x of [-1.22,0,1.22]){
        draw(a,dark,x,3.9,3.21,.023,.8,.023);
        draw(a,red,x+.146,4.18,3.21,.29,.15,.035,.11*Math.sin(t*4+x));
        if(night>.35)draw(l,gold,x,2.57,2.817,.043,.082,.022);
      }
    }else{
      for(let j=0;j<27;j++){
        const u=(t*1.3+j*.343)%1;
        draw(o,j%2?stone:lake,.19*Math.sin(j*13),1.31-u*u,2.24-.19*u,.029,.127,.034);
        draw(o,0xc0f4ff,.36*Math.sin(j)*u,.39+.24*Math.sin(u*Math.PI),2.13-.44*u,.054*(1-u),.038,.052);
      }
    }
    const bob=.026*Math.sin(t*2+i);
    draw(a,0x985032,1.23,.11+bob,-1.97,1.95,.072,.3);
    for(const d of [-1,1]){
      const x=1.22+d*.68;
      draw(o,stone,x,.102+bob,-2.36,.174,.098,.36);
      draw(a,dark,x,.35+bob,-2.36,.015,.51,.015);
      for(let n=0;n<6;n++)draw(a,n%2?stone:red,x+.058,.22+bob+n*.056,-2.36,.19-.026*n,.059,.02);
    }
    if(!near)continue;
    for(let j=0;j<26;j++){
      const x=2.56*Math.sin(1.63*j+i),z=1.42+.1*Math.cos(j),y=.61+.055*Math.sin(j);
      draw(a,0x418242,x,y,z,.023,.25,.025,.21*Math.sin(t*2+j));
      draw(o,[stone,red,0x987ce7,gold][j%4],x,y+.129,z,.048,.036,.049);
      if(j%8===0){
        const flight=Math.max(0,Math.sin(t*.7+j));
        for(const d of [-1,1])draw(o,0xffac31,x+.4*flight+d*.043,y+.19+flight*.41,z,.061,.014,.045,d*Math.sin(t*14)*flight);
      }
    }
  }
  for(let j=0;j<3;j++){
    const x=10*Math.sin(t*.047+j*2.1),z=11*Math.cos(t*.047+j*2.1),y=3.1+.36*Math.sin(t*.42+j);
    o.add([red,gold,0x37a796][j],x,y,z,.37,.48,.37);
    a.add(0x9c5e38,x,y-.62,z,.19,.16,.19);
    for(const d of [-1,1])a.add(stone,x+d*.093,y-.46,z,.015,.23,.015);
  }
  for(let j=0;j<15;j++){
    const u=(t*.15+j*.37)%1;
    const k=Math.min(1,u*1.48);
    o.add(j%2?0xe98333:0xd9a422,4.6*Math.sin(j)+k,.028+1.66*(1-k),5.24+.19*Math.cos(j+k*6),.061,.012,.038,j,Math.sin(12*k)*(1-k));
    if(party && night>.25)l.add(gold,1.25*Math.sin(j+t*.071),.147+.014*Math.sin(t+j),.44*Math.cos(j+t*.071),.046,.068,.046);
  }
}
