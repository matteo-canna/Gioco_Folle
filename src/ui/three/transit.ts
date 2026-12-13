import * as T from 'three';
import { artX, type Terrain } from './diorama';

// A complete circuit starts and ends at rest. The ramp is fully retracted before sailing.
export function crossing(time:number, travel:number, dwell:number) {
  const phase=time%(travel+dwell);
  const u=Math.max(0,(phase-dwell)/travel);
  const ramp=Math.max(0,Math.min(1,phase/.8,(dwell-phase)/.8));
  return {distance:u-Math.sin(2*Math.PI*u)/(2*Math.PI), speed:Math.sin(Math.PI*u)**2, ramp, phase};
}

export const lakeRoutes: [number,number][][]=[
  [[330,798],[280,784],[254,719],[275,666],[372,651],[420,706],[402,774]],
  [[420,463],[500,420],[561,465],[492,525],[421,511]],
  [[273,710],[312,689],[369,713],[334,746],[274,749]],
];

export function windPhase(t:number){
  return .93*t+.49*Math.sin(.53*t)+.18*Math.sin(1.71*t);
}

function kit(){
  const cube=new T.BoxGeometry();
  const palette=new Map<number,T.MeshStandardMaterial>();
  return (g:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number)=>{
    if(!palette.has(c)) palette.set(c,new T.MeshStandardMaterial({color:c,roughness:.72}));
    const m=new T.Mesh(cube,palette.get(c));
    m.position.set(x,y,z);
    m.scale.set(w,h,d);
    m.castShadow=m.receiveShadow=true;
    g.add(m);
    return m;
  };
}

export function pier(t:Terrain){
  const box=kit(), dock=new T.Group(), obj=new T.Group();
  const x=artX(330),z=artX(798);
  dock.position.set(x,t.waterY(x,z)+.065,z);
  obj.position.copy(dock.position);
  for(let i=0;i<15;i++) box(dock,i%2?0xb77449:0xd59961,0,0,.24+i*.051,.285,.032,.048);
  for(const s of [-1,1]) for(const u of [.25,.55,.88]){
    box(dock,0x563226,s*.124,-.082,u,.032,.32,.032);
    box(dock,0xffedb5,s*.124,.077,u,.041,.018,.041);
  }
  for(let i=0;i<7;i++) box(dock,i%2?0xbd4134:0xffe6be,(i-3)*.052,.233,.86,.052,.04,.282).rotation.x=.19;
  for(const s of [-1,1]) box(dock,0x713823,s*.13,.12,.87,.018,.24,.018);
  // Serrande e ceste del mercato all’arrivo del battello.
  let market=0;
  const stalls=[-1,1].map(s=>{
    const shutter=box(obj,0x30796d,s*.071,.108,.758,.126,.146,.014);
    const fruit=box(obj,s>0?0xffba39:0xdf583a,s*.084,.054,.723,.062,.047,.061);
    return {shutter,fruit};
  });
  const hinge=new T.Group();
  hinge.position.set(0,.019,.217);
  obj.add(hinge);
  box(hinge,0xffd57a,0,0,-.078,.102,.018,.156);
  const people=[0xc84239,0x36538a,0xe79621,0x007e73].map(c=>{
    const p=new T.Group();
    box(p,c,0,.046,0,.05,.075,.04);
    box(p,0xf5c797,0,.109,0,.044,.046,.044);
    obj.add(p);
    return p;
  });
  const step=(time:number)=>{
    const {phase,ramp}=crossing(time,48,8);
    const opening=Math.max(ramp,market/3);
    for(const {shutter,fruit} of stalls){
      shutter.scale.y=.146-.13*opening;
      shutter.position.y=.181-shutter.scale.y/2;
      fruit.visible=opening>.45;
    }
    hinge.rotation.x=1.48*(1-ramp);
    people.forEach((p,i)=>{
      const u=T.MathUtils.smoothstep(phase,1+i*.82,3.8+i*.82);
      const queue=.39+i*.107;
      p.visible=u<1 || phase>53+i*.5;
      const pos=phase>53 ? T.MathUtils.lerp(.83,queue,T.MathUtils.smoothstep(phase,53+i*.5,55+i*.3)) : T.MathUtils.lerp(queue,.066,u);
      p.position.set(0,.018+.008*Math.abs(Math.sin(pos*50)),pos);
    });
  };
  step(0);
  return {dock,obj,step,setMarket:(stage:number)=>{market=stage;}};
}

export function railPath(t:Pick<Terrain,'heightAt'>){
  const points=Array.from({length:41},(_,i)=>{
    const u=i/40;
    const x=artX(592+200*u+11*Math.sin(2*Math.PI*u));
    const z=artX(330-252*u+7*Math.sin(2*Math.PI*u));
    return new T.Vector3(x,t.heightAt(x,z)+.029,z);
  });
  return new T.CatmullRomCurve3(points);
}

export function railway(t:Terrain,light:T.Material){
  const box=kit(), station=new T.Group(), obj=new T.Group();
  const rail=railPath(t), length=rail.getLength();
  const p=new T.Vector3(), dir=new T.Vector3();
  for(let j=0;j<52;j++){
    const u=(j+.5)/52;
    const beam=new T.Group();
    beam.position.copy(rail.getPointAt(u,p));
    beam.lookAt(dir.copy(p).add(rail.getTangentAt(u)));
    station.add(beam);
    box(beam,0x573533,0,-.019,0,.207,.026,.03);
    for(const s of [-1,1])box(beam,0x475161,s*.052,-.002,0,.015,.017,length/50);
    if(j>=3 && j<=15){
      box(beam,0xb9a797,.209,0,0,.178,.065,length/50);
      if(j%5===0)box(beam,0x4a3831,.258,.147,0,.024,.285,.024);
      box(beam,0x733727,.214,.286,0,.24,.041,length/50);
    }
  }
  const cars=[0,1,2].map(i=>{
    const car=new T.Group();
    obj.add(car);
    box(car,0x242e3a,0,.031,0,.145,.05,.273);
    box(car,i===1?0x9e2731:0xdd3c2a,0,.105,0,.164,.122,.3);
    box(car,0xffeda8,0,.088,0,.168,.012,.301);
    for(const side of [-1,1])for(const offset of [-.106,-.045,.019]){
      const pane=box(car,0x28485a,.083*side,.128,offset,.008,.047,.048);
      pane.material=light as T.MeshStandardMaterial;
    }
    const door=box(car,0x213341,.088,.096,.102,.01,.111,.069);
    const roof=box(car,0xf3f5ff,0,.177,0,.18,.022,.314);
    return {car,door,roof};
  });
  const step=(time:number)=>{
    const cycle=crossing(time,13,5);
    const u=Math.floor(time/18)%2 ? 1-cycle.distance : cycle.distance;
    cars.forEach(({car,door,roof},i)=>{
      const s=(.16+i*.342+(length-1.004)*u)/length;
      car.position.copy(rail.getPointAt(s,p));
      car.lookAt(dir.copy(p).add(rail.getTangentAt(s)));
      door.position.z=.102-(u===0 ? cycle.ramp*.07 : 0);
      roof.scale.y=.022+.012*Math.min(1,time/50);
    });
  };
  step(0);
  return {station,obj,step};
}
