import type {batch} from './lake';

// I due cavi condividono la stessa catenaria. I ganci seguono la spezzata
// disegnata, anche al cambio di direzione nelle stazioni.
const dx=-1.24,dz=-4.25,run=Math.hypot(dx,dz);
const yaw=Math.atan2(-dz,dx),ux=dx/run,uz=dz/run;
const span=16;
const heights=Array.from({length:span+1},(_,i)=>{
  const t=i/span;
  return 1.38+1.12*t-.51*t*(1-t);
});
const xAt=(t:number,d:number)=>4.18+t*dx-uz*d;
const zAt=(t:number,d:number)=>1.68+t*dz+ux*d;
type Add=(shape:number,tint:number,x:number,y:number,z:number,w:number,h:number,d:number,glow?:boolean,turn?:number,tilt?:number)=>void;

export function cableway(add:Add){
  for(const t of [0,1]){
    const x=xAt(t,0),z=zAt(t,0),h=heights[t*span];
    const base=t?1.12:.17;
    if(t)add(3,0x768395,x,.68,z,.45,1.37,.46);
    for(const d of [-.132,.132]){
      add(0,0x514139,xAt(t,d),(base+h)/2,zAt(t,d),.054,h-base,.054,false,yaw);
      for(let j=1;j<=6;j++)add(0,0xa97755,xAt(t,d),base+j*.152,zAt(t,d),.091,.021,.081,false,yaw);
    }
    add(0,0x633f32,x,h+.037,z,.27,.078,.82,false,yaw);
    add(0,t?0xeaf6ff:0x9e3b2b,x,h+.096,z,.32,.052,.88,false,yaw);
    add(1,0xffd88f,x,h+.16,z,.046,.078,.046,true);
  }
  for(const d of [-.214,.214])for(let i=0;i<span;i++){
    const t=(i+.5)/span,dy=heights[i+1]-heights[i];
    add(0,0x31343f,xAt(t,d),(heights[i]+heights[i+1])/2,zAt(t,d),
      Math.hypot(run/span,dy)+.005,.014,.013,false,yaw,Math.atan2(dy,run/span));
  }
}

export function gondolas(a:ReturnType<typeof batch>,time:number,night:number){
  const u=Math.min(1,Math.max(-1,1.12*Math.cos(time*.39)));
  for(const sign of [-1,1]){
    const t=.5+sign*.462*u,d=sign*.214;
    const k=t*span,j=Math.floor(k);
    const y=heights[j]+(heights[j+1]-heights[j])*(k-j);
    const x=xAt(t,d),z=zAt(t,d);
    const swing=sign*.054*Math.sin(time*2.7)*(1-.66*u*u);
    const paint=sign===1?0xc0352a:0x116c75;
    const part=(c:number,drop:number,w:number,h:number,depth:number,offset=0)=>{
      const shift=offset+drop*Math.sin(swing);
      a.add(c,x+ux*shift,y-drop*Math.cos(swing),z+uz*shift,w,h,depth,yaw,swing);
    };
    part(0x2d333b,0,.098,.047,.049);
    part(0x443630,.071,.022,.143,.022);
    part(0xf8e8bb,.145,.296,.036,.248);
    part(night>.35?0xffcc79:0x284955,.216,.252,.129,.21);
    for(const k of [-1,0,1])part(paint,.218,.019,.123,.216,k*.121);
    part(paint,.314,.268,.093,.226);
    part(0xe4b877,.365,.249,.016,.211);
  }
}
