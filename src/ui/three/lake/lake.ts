import {skyTraffic} from './skyTraffic';
import {festivities} from './festival';
import {gondolas} from './gondola';
import {airship,steer} from './airship';
import {vapour} from './vapour';
import {lakeTrain,railRadius,railSpeed} from './railway';
import {makeDrake,flyDrake} from './flight';
import {realm} from './realm';
import * as T from 'three';
import { board } from '../../../data';
import type { GameState } from '../../../engine';
import { appearanceOf, playerColor } from '../../characters';
import type { QualityLevel } from '../../quality';
import type { TokenView } from '../pieces';
import { boardSide, spaceCenter, textRotation } from '../layout';
import { shoreline } from './shore';
import type {City} from '../city';
import {borgo} from './borgo';
import {festival,village,invalidateHills} from './life';
import { LakeLens } from './lens';

export function prosperity(s:Pick<GameState,'ownership'|'round'|'phase'>){
  if(s.phase==='gameOver')return 1;
  let points=0;
  for(const plot of Object.values(s.ownership)) points+=plot.mortgaged ? .25 : 1+plot.houses*.65;
  return Math.min(1,points/41+Math.min(.25,(s.round-1)*.013));
}

// Piccoli oggetti raggruppati per materiale, riutilizzati fra un turno e il successivo.
export function batch(shape:T.BufferGeometry,material:T.Material,capacity:number){
  const mesh=new T.InstancedMesh(shape,material,capacity);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const matrix=new T.Matrix4(), color=new T.Color();
  const palette=new Array<number|string>(capacity);
  mesh.setColorAt(0,color);
  const attrs=[mesh.instanceMatrix,mesh.instanceColor!.setUsage(T.DynamicDrawUsage)];
  const first=[capacity,capacity],last=[-1,-1];
  const bounds=mesh.boundingSphere=new T.Sphere();
  let radius=0;
  mesh.count=0;
  return {
    mesh,
    add(c:number|string,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,tilt=0){
      if(mesh.count>=capacity)return;
      // Rotazione YXZ con X nullo. Evita la conversione in quaternione.
      const cy=Math.cos(yaw),r=Math.sin(yaw),u=Math.cos(tilt),v=Math.sin(tilt);
      matrix.set(cy*u*w,-cy*v*h,r*d,x, v*w,u*h,0,y, -r*u*w,r*v*h,cy*d,z, 0,0,0,1);
      const i=mesh.count++;
      radius=Math.max(radius,Math.max(Math.abs(x),Math.abs(y),Math.abs(z))+Math.max(w,h,d));
      if(palette[i]!==c){
        palette[i]=c;
        color.set(c);
        mesh.setColorAt(i,color);
        first[1]=Math.min(first[1],i);last[1]=i;
      }
      for(let j=0;j<16;j++)if(attrs[0].array[i*16+j]!==Math.fround(matrix.elements[j])){
        mesh.setMatrixAt(i,matrix);
        first[0]=Math.min(first[0],i);last[0]=i;
        break;
      }
    },
    prefix(){return {count:mesh.count,radius};},
    reuse(saved:{count:number,radius:number}){mesh.count=saved.count;radius=saved.radius;},
    finish(){
      if(!mesh.count)return;
      bounds.radius=radius*Math.sqrt(3);
      radius=0;
      for(let j=0;j<2;j++){
        if(last[j]<0)continue;
        const attr=attrs[j];
        const start=first[j]*attr.itemSize,end=(last[j]+1)*attr.itemSize;
        const pending=attr.updateRanges[0];
        const lo=pending?Math.min(start,pending.start):start;
        const hi=pending?Math.max(end,pending.start+pending.count):end;
        attr.clearUpdateRanges();
        attr.addUpdateRange(lo,hi-lo);
        first[j]=capacity;last[j]=-1;
        attr.needsUpdate=true;
      }
    },
    dispose(){mesh.dispose();shape.dispose();material.dispose();}
  };
}

type Cue={kind:'opening'|'rent'|'buy'|'bid'|'pass'|'jail'|'case'|'district'|'work'|'win'|'pop'|'cash'|'wallet',at:number,point:T.Vector3,end?:T.Vector3};
const white=0xffeed4,green=0x287459,cream=0xffebbd,red=0xc53222,gold=0xffbd3b,ink=0x20343c;
export class Lake {
  pressure=0;
  ultra=false;
  near=true;
  private bank=shoreline(boardSide()+7.4);
  private bands=batch(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.36,metalness:.16}),64);
  private fixtures=batch(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.6}),1900);
  private actors=batch(new T.BoxGeometry(),new T.MeshLambertMaterial(),1080);
  private lights=batch(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),760);
  private coins=batch(new T.CylinderGeometry(.5,.5,1,16),new T.MeshStandardMaterial({metalness:.4,roughness:.27,emissive:0x633100}),32);
  private orbs=batch(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial(),540);
  private sets=[this.bands,this.orbs,this.fixtures,this.actors,this.lights,this.coins];
  private lens?:LakeLens;
  private activity=0;
  private time=0;
  private clock=0;
  private cues:Cue[]=[];
  private depress=new Map<number,number>();

  private secondsSky={value:0};
  private darkness={value:0};
  private fallback=import.meta.env.MODE==='desktop'?new T.Group():undefined;
  private world=realm(boardSide(),this.secondsSky,this.darkness,this.fallback);
  private desktopParts?:{dispose:()=>void,animate:(time:number)=>void,train:T.Mesh};
  private train=lakeTrain(this.secondsSky);
  private drake=makeDrake(this.secondsSky);
  private sparks=festivities(this.secondsSky);
  private traffic=skyTraffic(this.secondsSky);
  private ship=airship(this.secondsSky);
  private mist=vapour(this.secondsSky,this.darkness);
  private group=new T.Group();
  private insects=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({color:0xffef91,toneMapped:false}),44);
  private cycle={value:new T.Vector2()};
  private frustum=new T.Frustum();
  private vp=new T.Matrix4();
  private sectors=this.bank.frames.map(f=>new T.Sphere(new T.Vector3(0,1,0).applyMatrix4(f),6));
  private visible=[true,true,true,true];
  view(camera:T.Camera){
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(let i=0;i<4;i++)this.visible[i]=this.frustum.intersectsSphere(this.sectors[i]);
  }
  private previousRain=false;
  private rainbowUntil=0;
  private chimneys:T.Vector3[]=[];
  private readonly origin=new T.Vector3();
  private readonly spot=new T.Vector3();
  constructor(scene:T.Scene,private tiles:T.Mesh[]){
    this.world.add(this.drake,this.train,this.ship,this.mist,this.sparks,this.traffic);
    this.group.add(this.world,this.bank.mesh,...this.sets.map(s=>s.mesh));
    const insects=this.insects;
    insects.visible=false;
    insects.boundingSphere=new T.Sphere(new T.Vector3(),6);
    insects.material.onBeforeCompile=shader=>{
      shader.uniforms.cycle=this.cycle;
      shader.vertexShader='uniform vec2 cycle;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        float j=float(gl_InstanceID);
        float t=cycle.x;
        float radius=.017*cycle.y*(.55+.45*sin(t*2.7+j));
        vec3 transformed=position*radius+vec3(3.8*sin(j*18.6)+.19*sin(t+j),
          .48+.12*sin(t*1.83+j),3.9*cos(j*2.38));
      `);
    };
    this.group.add(insects);
    scene.add(this.group);
  }
  async loadDesktop(city:City,ready:(casters:T.Mesh[])=>void){
    const original=city.group.getObjectByName('lake-water');
    if(!this.fallback || !(original instanceof T.Mesh) || !original.material.normalMap)return;
    const normals=original.material.normalMap;
    try{
      // La condizione sull'import evita che Vite emetta anche il GLB nel sito.
      const backend=import.meta.env.MODE==='desktop'?await import('./desktop/model'):null;
      if(!backend || !this.group.parent)return;
      const parts=await backend.desktopLago(normals,{time:this.secondsSky,dark:this.darkness,rain:city.lakeRain,leaves:city.leafTone});
      // La partita può essere stata chiusa durante la decodifica del GLB.
      if(!this.group.parent){parts.dispose();return;}
      if(!city.mountLakeFleet(parts.boats,parts.paddle)){
        parts.dispose();
        return;
      }
      this.drake.geometry.dispose();
      this.drake.geometry=parts.dragon.geometry;
      this.desktopParts=parts;
      parts.train.visible=this.train.visible;
      this.train.visible=false;
      parts.animate(this.time);
      this.train.position.y=parts.railOffset;
      // Il vapore viaggia nel lotto condiviso. Spostiamo una sola volta
      // i vertici del camino, lasciando ferme le sorgenti del vulcano.
      const {position,seed}=this.mist.geometry.attributes;
      for(let i=0;i<position.count;i++){
        if(seed.getX(i)===1)position.setY(i,1.33+parts.railOffset);
      }
      position.needsUpdate=true;
      this.group.add(parts.scene);
      this.fallback.visible=false;
      if(city.lakeFallback)city.lakeFallback.visible=false;
      original.visible=false;
      // Ricrea anche l'elenco delle superfici immobili per la nuova geometria.
      this.lens?.dispose();
      this.lens=undefined;
      ready(parts.casters);
    }catch(error){
      console.warn('Lago 3D per Mac non disponibile, uso il paesaggio integrato.',error);
    }
  }
  private cue(kind:Cue['kind'],point:T.Vector3,end?:T.Vector3){
    this.cues.push({kind,point:point.clone(),end:end?.clone(),at:this.clock});
    if(this.cues.length>32)this.cues.shift();
  }
  update(prev:GameState|null,s:GameState,motion:boolean){
    this.activity=prosperity(s);
    if(!motion)this.skip();
    if(prev && prev!==s && motion){
      const count=Math.max(0,(s.eventCount??s.log.length)-(prev.eventCount??prev.log.length));
      for(const row of s.log.slice(s.log.length-Math.min(s.log.length,count))){
        if(typeof row==='string')continue;
        const player=s.players.find(p=>p.name===row.p?.name);
        if(!player)continue;
        if(row.k==='log.rent'){
          const owner=s.players.find(p=>p.name===row.p?.owner);
          if(owner)this.cue('rent',spaceCenter(player.position),spaceCenter(owner.position));
        }
        if(row.k==='log.passGo')this.cue('pass',spaceCenter(0));
      }
      for(const p of s.players){
        const before=prev.players[p.id];
        if(!before)continue;
        if(p.money!==before.money)this.cue(p.money>before.money?'cash':'wallet',spaceCenter(p.position));
        if(p.inJail&&!before.inJail)this.cue('jail',spaceCenter(p.position));
        if(p.bankrupt&&!before.bankrupt)this.cue('case',spaceCenter(p.position));
      }
      if(s.phase==='gameOver'&&prev.phase!=='gameOver')this.celebrate();
      if(s.auction&&!s.auction.secret&&prev.auction?.highestBid!==s.auction.highestBid){
        const lot=board.spaces.findIndex(x=>x.id===s.auction?.spaceId);
        if(lot>=0)this.cue('bid',spaceCenter(lot));
      }
    }
    // Denaro, passaggi di turno e lanci non cambiano l'arredo dei lotti.
    if(prev && prev.round===s.round && board.spaces.every(space=>{
      const a=prev.ownership[space.id],b=s.ownership[space.id];
      return a?.owner===b?.owner && a?.houses===b?.houses && a?.mortgaged===b?.mortgaged;
    }) && s.players.every((p,i)=>prev.players[i] && playerColor(p)===playerColor(prev.players[i])))return;
    const b=this.fixtures;
    b.mesh.count=this.bands.mesh.count=0;
    this.chimneys.length=0;
    board.spaces.forEach((space,i)=>{
      const plot=s.ownership[space.id],old=prev?.ownership[space.id];
      const center=spaceCenter(i),angle=textRotation(i);
      const cos=Math.cos(angle),sin=Math.sin(angle);
      const add=(c:number|string,x:number,y:number,z:number,w:number,h:number,d:number)=>
        b.add(c,center.x+cos*x+sin*z,y,center.z-sin*x+cos*z,w,h,d,angle);
      // Fascia esterna: sulle caselle rimangono liberi prezzo e pedine.
      if(space.type==='station'||space.type==='utility'||space.type==='tax'||space.type==='card'){
        const station=space.type==='station';
        const paint=station?0x136965:space.type==='tax'?0xa64424:space.type==='card'?0x335990:0xc4812a;
        const h=station?.32:.17;
        add(cream,0,h/2-.03,.88,.47,h,.23);
        add(paint,0,h-.02,.88,.57,.047,.31);
        for(const x of [-.14,0,.14])add(ink,x,h*.48,.755,.076,h*.61,.018);
        if(station){
          add(cream,0,.405,.9,.16,.19,.15);
          add(red,0,.51,.9,.2,.04,.2);
          add(gold,0,.42,.81,.09,.09,.022);
        }
      }
      if(space.type==='start'){
        // Faro a fasce, sulla diagonale esterna del via.
        for(let j=0;j<5;j++)add(j%2?red:cream,.72,.045+.106*j,.72,.28-.022*j,.106,.28-.022*j);
        add(gold,.72,.568,.72,.13,.115,.13);
        add(red,.72,.65,.72,.27,.055,.27);
      }else if(space.type==='free'){
        for(const x of [.46,.94])add(cream,x,.17,.72,.048,.42,.048);
        for(let j=0;j<7;j++)add(j%2?cream:0x14867d,.4+j*.1,.394,.72,.1,.06,.58);
        add(0x93542b,.7,.07,.72,.44,.12,.19);
      }else if(space.type==='jail'||space.type==='goToJail'){
        for(const x of [.45,.95])add(0xb46747,x,.18,.72,.16,.46,.22);
        for(let j=0;j<5;j++)add(ink,.52+j*.09,.16,.72,.026,.4,.042);
        add(space.type==='jail'?ink:red,.7,.432,.72,.79,.087,.29);
      }
      if(space.type!=='property')return;
      const districtIndex=board.groups.findIndex(g=>g.id===space.group);
      const paint=board.groups[districtIndex]?.color??cream;
      this.bands.add(paint,center.x-sin*.429,.011,center.z-cos*.429,.84,.025,.048,angle);
      if(!plot){
        add(0x507844,0,.005,.88,.38,.066,.18);
        for(const x of [-.14,.02,.14])add(x===.02?cream:0xe26252,x,.058,.88,.045,.045,.05);
        return;
      }
      const owner=playerColor(s.players[plot.owner]);
      if(motion&&prev&&(!old||old.owner!==plot.owner)){
        this.cue('buy',center);
        const district=board.spaces.filter(x=>x.type==='property'&&x.group===space.group);
        if(district.every(x=>s.ownership[x.id]?.owner===plot.owner)){
          board.spaces.forEach((x,j)=>{if(district.includes(x)){
            this.cue('district',spaceCenter(j));
          }});
        }
      }
      if(motion&&old&&plot.houses>old.houses){
        this.cue(plot.houses===5?'opening':'work',center);
      }
      for(const side of [-1,1]){
        add(plot.mortgaged?0x706c70:owner,side*.305,.039,.885,.136,.11,.21);
        add(cream,side*.305,.112,.885,.155,.035,.23);
      }
      if(!plot.houses && !plot.mortgaged){
        add(0x50854c,0,.014,.88,.43,.045,.23);
        for(let j=-1;j<2;j++)add(j===0?paint:cream,j*.124,.063,.87,.049,.044,.057);
      }
      const full=board.spaces.every(x=>x.type!=='property'||x.group!==space.group||s.ownership[x.id]?.owner===plot.owner);
      if(full){
        for(let j=-4;j<=4;j++)add(j%2?paint:cream,j*.101,.023,.59,.096,.019,.12);
        for(const x of [-.39,.39]){
          add(ink,x,.115,.68,.022,.21,.022);
          add(gold,x,.231,.68,.055,.057,.055);
        }
      }
      if(plot.mortgaged){
        add(0x58443b,0,.135,.9,.35,.27,.15);
        for(let j=0;j<5;j++)add(0x887667,0,.05+j*.044,.817,.32,.034,.02);
        add(cream,0,.183,.735,.23,.123,.022);
        add(red,0,.183,.717,.149,.032,.016);
      }
      if(plot.houses>0){
        const height=.16+districtIndex*.016+Math.min(4,plot.houses)*.035;
        // Logge, terrazze, abbaini e torrette alternate secondo il quartiere.
        for(let level=1;level<Math.min(5,plot.houses);level++)
          add(level%2?paint:cream,0,height*level/5,.812,.42,.015,.05);
        for(const side of [-1,1]){
          if(districtIndex%4===0)add(paint,side*.088,height+.06,.91,.16,.075,.19);
          if(districtIndex%4===1)add(cream,side*.18,height*.52,.804,.025,height,.04);
          if(districtIndex%4===2)add(paint,side*.16,height+.083,.91,.078,.147,.13);
          if(districtIndex%4===3)add(cream,side*.14,height+.047,.91,.026,.094,.21);
          if(plot.houses===2)add(cream,side*.235,.071,.746,.024,.115,.16);
          if(plot.houses===3)add(0xdac6a0,side*.165,.023,.704,.13,.028,.16);
        }
        add(cream,0,height*.5,.92,.39,height,.17);
        add(paint,0,height,.92,.45,.048,.22);
        for(let w=-1;w<=1;w++){
          add(plot.mortgaged?ink:gold,w*.115,height*.6,.824,.064,.09,.024);
          if(plot.mortgaged)add(0x513b36,w*.115,height*.6,.804,.091,.11,.015);
        }
        if(districtIndex%2)add(paint,.14,height+.068,.91,.086,.14,.088);
        if(districtIndex>=4)add(cream,-.17,height+.043,.91,.063,.1,.062);
        if(!plot.mortgaged){
          this.chimneys.push(new T.Vector3(center.x+sin*.92,height+.12,center.z+cos*.92));
          add(owner,0,.068,.68,plot.houses===5?.49:.25,.078,.115);
          add(ink,0,.124,.68,.141,.04,.09);
          add(cream,0,height*.41,.795,.43,.022,.069);
          add(0xe19a68,.1,height*.55,.779,.043,.066,.042);
        }
      }
      if(plot.mortgaged){
        for(let j=0;j<7;j++)add(0x767830,j*.07-.2,.045,.67,.029,.092+.066*Math.sin(j),.039);
        add(red,0,.3,.76,.36,.069,.03);
      }else if(plot.houses>=2){
        for(const side of [-1,1]){
          add(0x17593c,side*.32,.24,.89,.074,.25,.085);
          if(plot.houses>=3)add(0x459450,side*.32,.355,.89,.052,.11,.055);
          if(plot.houses>=4)add(cream,side*.26,.24,.99,.038,.45,.037);
        }
        if(plot.houses===5){
          for(const d of [-1,1]){
            add(paint,d*.227,.566,.92,.017,.145,.018);
            add(d===1?red:cream,d*.227,.65,.92,.123,.027,.136);
            add(green,d*.34,.19,.68,.1,.15,.092);
          }
          add(cream,0,.45,.92,.55,.09,.26);
          add(0x36d5dd,0,.501,.92,.39,.015,.19);
          add(gold,0,.43,.777,.49,.052,.026);
          for(let j=0;j<5;j++)add(cream,j*.092-.18,.46,.76,.026,.061,.02);
        }
      }
    });
    b.finish();this.bands.finish();
  }
  celebrate(){this.cue('win',this.origin);}
  get seconds(){return this.time;}
  pop(p:T.Vector3){this.cue('pop',p);}
  get active(){return this.cues.length>0 || this.depress.size>0;}
  land(index:number){
    this.depress.set(index,this.clock);
  }
  skip(){
    this.cues.length=0;

    for(const i of this.depress.keys())this.tiles[i].position.y=-.068;
    this.depress.clear();
  }
  step(dt:number,playDt:number,still:boolean,night:number,quality:QualityLevel,tokens:TokenView[],s:GameState|null,raining:boolean,moving=false,city?:City,phase=0,dice:T.Object3D[]=[]){
    if(!s)return;
    const low=quality==='bassa' || this.pressure===3;
    if(still)this.skip();
    else {this.time+=dt;this.clock+=playDt; if(moving) for(const cue of this.cues)cue.at+=playDt;}
    if(this.previousRain&&!raining&&!still)this.rainbowUntil=this.time+10;
    this.previousRain=raining;
    const engine=this.desktopParts?.train ?? this.train;
    engine.visible=!low && !!city?.ground;
    this.train.rotation.y=this.time*railSpeed;
    if(!still)this.desktopParts?.animate(this.time);
    this.drake.visible=!low;
    flyDrake(this.drake,this.time);
    this.ship.visible=this.traffic.visible=!low;
    this.mist.visible=this.sparks.visible=!low && !still;
    steer(this.ship,this.time);
    this.secondsSky.value=this.time;this.darkness.value=night;
    const a=this.actors,l=this.lights,k=this.coins,time=this.time;
    a.mesh.count=l.mesh.count=k.mesh.count=this.orbs.mesh.count=0;
    if(!low && city?.ground){
      village(a,l,this.orbs,time,s.round,night,raining,still,city.ground,city.vessels,phase,this.frustum);
      gondolas(a,time,night);
    }else invalidateHills(a);
    borgo(this.bank.frames,a,this.orbs,l,time,night,festival(s.round),this.near && !low,this.visible);
    if(!low && city?.ground){
      if(!still){
        for(let i=0;i<10;i++){
          const f=(time*1.6+i*.1)%1,angle=i*2.4,r=.036*(1-f);
          l.add(i%2?0xffbe55:0xff6935,.8+.32*f*Math.cos(angle),1.37+1.85*f*(1-f),2.52+.32*f*Math.sin(angle),r,r*1.5,r);
        }
      }
      const angle=this.train.rotation.y;
      l.add(0xffefb9,railRadius*Math.sin(angle)+.20*Math.cos(angle),1.128+this.train.position.y,
        railRadius*Math.cos(angle)-.20*Math.sin(angle),.042,.042,.042);
      if(!this.desktopParts){
        // Solo il modello integrato usa gocce e scintille lungo questi percorsi.
        for(let j=0;j<16;j++){
          const f=(time*1.35+j*.277)%1;
          const z=-1.52+.19*Math.sin(j*4);
          this.orbs.add(j%3?0x65bddd:0xe1ffff,2.25-.82*f,1.05-.91*f*f,z,.096,.155,.052,0,.4+f);
          this.orbs.add(0xbbfaff,1.42-.26*f,.14+.095*Math.sin(f*Math.PI),z,.072,.054,.072);
        }
        for(let i=0;i<9;i++){
          const f=(time*.64+i/9)%1;
          l.add(0xff9827,.8+.48*f,1.33-f*1.04,2.82+.19*f,.036,.067,.036);
        }
        for(let i=0;i<11;i++){
          const u=(time*.6+i*.32)%1;
          l.add(0x9bfdff,-1.64+.29*Math.sin(i*2.4)*Math.sqrt(i),.6+u*.85,-1.42+.29*Math.cos(i*2.4)*Math.sqrt(i),.026,.041,.026);
        }
      }
      if(this.near)this.promenade(time);
      if(s.phase==='gameOver')for(const vessel of city.vessels)if(vessel.visible){
        const p=vessel.position;
        for(let j=-3;j<=3;j++)l.add(j%2?gold:white,p.x+j*.062*Math.cos(vessel.rotation.y),p.y+.2+.025*Math.abs(j),p.z-j*.062*Math.sin(vessel.rotation.y),.021,.021,.021);
      }
      if(!still)for(const p of this.chimneys)for(let j=0;j<3;j++){
        const f=(time*.62+j/3)%1;
        this.orbs.add(0xdbdad1,p.x+.14*f,p.y+.25*f,p.z,.033*(1-f),.034,.035);
      }
    }
    if(!low && !still){
      const cat=(time%36-12)/7;
      if(cat>0 && cat<1)for(const token of tokens){
        if(!token.queue.length && token.mesh.visible && !token.character.reacting &&
           Math.hypot(token.mesh.position.x-(11*cat-5.5),token.mesh.position.z-5)<.29)
          token.character.react('surprise');
      }
    }
    for(const die of dice)if(!still){
      const p=die.position;
      for(let j=0;j<10;j++){
        const angle=j*.628+time*5,r=p.y<.34?.32:.19;
        l.add(gold,p.x+r*Math.cos(angle),p.y-.014*j,p.z+r*Math.sin(angle),.017,.017,.017);
      }
    }
    for(const [index,start] of this.depress){
      const u=Math.min(1,(this.clock-start)/.32);
      this.tiles[index].position.y=-.068-.037*Math.sin(u*Math.PI*1.65)*(1-u);
      if(u===1)this.depress.delete(index);
    }

    const lamps=this.bank.lamps;
    for(let i=0;i<lamps.length;i++){
      const isWindow=i%12>=4;
      const threshold=.19+.42*(.5+.5*Math.sin(i*42.31));
      if(isWindow ? night<threshold+.035*Math.sin(time*.23+i) : night<.22)continue;
      const p=lamps[i];
      l.add(i%3?0xffdf8d:0xffaf63,p.x,p.y,p.z,.065,isWindow ? .108 : .076,.065);
    }
    this.insects.visible=!low && night>.35;
    this.cycle.value.set(time,night);
    if(!low){
      for(const [i,route] of this.bank.walks.entries()){
        if(!this.visible[i])continue;
        const count=2+Math.floor(this.activity*7);
        for(let j=0;j<count;j++){
          const meet=(time+i*4)%24;
          const phase=time*(.17+.02*(j%3))+j*2.39+i;
          const pause=j<2 ? T.MathUtils.smoothstep(meet,5,8)*(1-T.MathUtils.smoothstep(meet,11,14)) : 0;
          const p=this.spot.lerpVectors(route[0],route[1],.5+.48*Math.sin(phase)*(1-pause)+(j?1:-1)*.019*pause);
          const y=p.y+.009*Math.abs(Math.sin(phase*28))*(1-pause);
          a.add(cream,p.x+.05,y+.116,p.z,.026,.097,.025,0,pause*(1+.37*Math.sin(time*5)));
          a.add([red,0x29667e,gold,0x359079][j%4],p.x,y+.088,p.z,.083,.15,.07);
          a.add(0xfac992,p.x,y+.2,p.z,.081,.083,.082);
        }
      }
      if(night>.35){
        const star=(time%16)-6;
        if(star>0 && star<1.6)for(let j=0;j<16;j++){
          const x=star-j*.022;
          l.add(0xfff6e1,-5+x*5,2.2-x,-4.1,.048,.025-j*.001,.028);
        }
      }
      if(this.rainbowUntil>time&&night<.4&&!still){
        const colors=[0xf68b77,0xffcb76,0xffedb5,0x8cdfbc,0x7dc7f2,0xbcabea];
        for(let j=0;j<40;j++)for(let m=0;m<6;m++){
          const u=j*Math.PI/39,r=2.1-.044*m;
          if(j%2===0)l.add(colors[m],Math.cos(u)*1.12,.112,.3*Math.sin(u)+.025*m+.016*Math.sin(time*5+j),.047,.005,.014);
          l.add(colors[m],Math.cos(u)*r,.4+Math.sin(u)*r,-7.3,.12,.026,.026,0,u-Math.PI/2);
        }
      }
    }
    // Vita della città: le luminarie avanzano con il patrimonio costruito.
    if(night>.16 || s.phase==='gameOver'){
      const count=Math.floor(12+this.activity*52);
      for(let j=0;j<count;j++){
        const angle=(j%4)*Math.PI/2;
        const x=(Math.floor(j/4)-7.5)*.8;
        l.add(j%3===0?0xff825e:0xffe98a,x*Math.cos(angle)+6.27*Math.sin(angle),.05,
          6.27*Math.cos(angle)-x*Math.sin(angle),.048,.05,.048);
      }
    }
    if(!low)board.spaces.forEach((space,i)=>{
      if(space.type!=='station' && space.type!=='utility' && space.type!=='start')return;
      const pos=this.tiles[i].position,angle=textRotation(i);
      const x=pos.x+.88*Math.sin(angle),z=pos.z+.88*Math.cos(angle);
      if(space.type==='utility')for(let j=0;j<3;j++)
        a.add(cream,x,.36,z,.034,.29,.017,angle,time+j*Math.PI/3);
      if(space.type==='station')a.add(red,x+.25*Math.sin(time*2),.079,z,.143,.078,.099,angle);
      if(space.type==='start')l.add(gold,x+.72,.569,z-.16,.052+.021*Math.sin(time*4),.065,.065);
    });
    if(!still && !moving)this.effects(tokens,s,low);
    for(const set of [a,l,k,this.orbs])set.finish();
  }
  private readonly originForCafe=new T.Vector3();
  private readonly up=new T.Vector3(0,1,0);
  private promenade(t:number){
    const a=this.actors,o=this.orbs;
    for(const [i,p] of this.bank.lamps.entries()){
      if(i%12<4)continue;
      const yaw=Math.floor(i/12)*Math.PI/2+.09*(Math.floor(i/12)-1.5);
      const x=Math.cos(yaw),z=-Math.sin(yaw);
      for(const d of [-.068,.068])a.add(i%2?red:white,p.x+x*d,p.y,p.z+z*d,.033,.23,.023,yaw);
      const offset=.04*Math.sin(t+i);
      if(i%3===0)a.add(ink,p.x+x*offset,p.y,p.z+z*offset,.055,.16,.03,yaw);
    }
    const offset=this.originForCafe;
    for(const [i,table] of this.bank.cafes.entries()){
      const yaw=Math.floor(i/2)*Math.PI/2+.09*(Math.floor(i/2)-1.5);
      const at=(x:number,z:number)=>offset.set(x,0,z).applyAxisAngle(this.up,yaw).add(table);
      for(const d of [-1,1]){
        const seat=at(d*.24,0);
        a.add(d===1?green:red,seat.x,seat.y+.077,seat.z,.088,.149,.081,yaw);
        o.add(0xffc694,seat.x,seat.y+.196,seat.z,.057,.061,.057);
        const cup=at(d*.117,0);
        a.add(white,cup.x,cup.y+.045+.098*Math.max(0,Math.sin(t*1.3+i+d))**6,cup.z,.032,.044,.032);
      }
      if(i%2===0){
        const waiter=at(.46+.45*Math.sin(t*.61+i),-.215);
        a.add(ink,waiter.x,waiter.y-.033,waiter.z,.084,.223,.074,yaw);
        o.add(cream,waiter.x,waiter.y+.112,waiter.z,.054,.06,.054);
        a.add(white,waiter.x,waiter.y+.041,waiter.z+.072,.152,.016,.105,yaw);
      }
    }
    for(const [i,pier] of this.bank.piers.entries()){
      const u=(t/22+i*.28)%1;
      const flight=T.MathUtils.smoothstep(u,.08,.28)*(1-T.MathUtils.smoothstep(u,.75,.98));
      const x=pier.x*(1-flight)+flight*2.9*Math.sin(u*6.28+i);
      const z=pier.z*(1-flight)+flight*2.9*Math.cos(u*6.28+i);
      const y=pier.y+.052+flight*(2.08+.22*Math.sin(t+i));
      o.add(white,x,y,z,.083,.045,.052);
      a.add(gold,x+.086,y,z,.053,.019,.019);
      const flap=.68*Math.sin(t*9+i)*flight;
      for(const d of [-1,1])a.add(white,x+d*(.056+.069*flight),y+.066*Math.sin(flap),z,.09+.105*flight,.021,.055,0,d*flap);
    }
    const p=this.bank.walks[0][0];
    const y=p.y+.15;
    o.add(green,p.x,y,p.z,.084,.13,.08);
    o.add(white,p.x,y+.14,p.z,.073,.073,.073);
    const cast=.54*Math.max(0,Math.cos(t*.38))**12;
    a.add(ink,p.x+.23,y+.15,p.z,.024,.59,.024,0,-.96+cast);
    const lift=Math.max(0,Math.sin(t*.38))**8;
    a.add(ink,p.x+.23+.295*Math.sin(.96-cast),y+.05+lift*.16+cast*.12,p.z,.009,.52-lift*.32,.009);
    if(lift>.24)o.add(0xff904d,p.x+.48,y-.27+lift*.32,p.z,.081,.038,.03,0,Math.sin(t*22));
    a.add(ink,p.x+.48,y-.24+lift*.32,p.z,.11,.08,.08);
    a.add(ink,p.x+.45,y-.17+lift*.32,p.z,.06,.12,.08);
    const u=(t%36-12)/7;
    if(u>0 && u<1){
      const x=11*u-5.5;
      o.add(0xdb732a,x,.13,5,.155,.084,.073);
      o.add(0xf39841,x+.13,.22,5,.092,.084,.082);
      for(const d of [-1,1])a.add(ink,x+.13,.305,5+d*.05,.046,.069,.032);
      a.add(0xdb732a,x-.165,.215,5,.035,.23,.039,0,.4*Math.sin(t*5));
    }
  }
  private effects(tokens:TokenView[],s:GameState,low:boolean){
    const l=this.lights,a=this.actors;
    for(let i=this.cues.length-1;i>=0;i--){
      const cue=this.cues[i],p=cue.point;
      const elapsed=this.clock-cue.at;
      const u=elapsed/(cue.kind==='win'?6:cue.kind==='case'?1.8:1.15);
      if(u<0)continue;
      if(u>=1){this.cues.splice(i,1);continue;}
      const pulse=Math.sin(Math.PI*u);
      switch(cue.kind){
        case 'cash':case 'wallet':
          a.add(0x753820,p.x-.22,.48,p.z,.18,.12,.064);
          for(let j=0;j<3;j++)
            a.add(cue.kind==='cash'?0x67c86e:cream,p.x-.22+j*.054,.49+pulse*(.08+j*.06),p.z,.119,.065,.016,0,j*.22);
          break;
        case 'opening':{
          const cut=T.MathUtils.smoothstep(u,.36,.78);
          for(const d of [-1,1]){
            a.add(gold,p.x+d*.42,.23,p.z,.035,.46,.035);
            a.add(red,p.x+d*(.21+.09*cut),.37-.13*cut,p.z,.42-.12*cut,.061,.023,0,d*.8*cut);
            a.add(white,p.x+d*.04,.37+.22*Math.abs(u-.36),p.z+.04,.033,.23,.025,0,d*(.15+Math.abs(u-.36)));
          }
          if(cut>0)for(let n=0;n<28;n++)a.add([red,gold,green,cream][n%4],p.x+cut*.6*Math.sin(n),.42+Math.sin(cut*3)*(.5+.32*Math.cos(n)),p.z+cut*.33*Math.cos(n),.036,.058,.012,n,cut*9);
          break;
        }
        case 'rent': case 'pass':
          if(cue.kind==='pass')for(let j=0;j<19;j++){
            const angle=j*Math.PI/18;
            l.add(j%2?gold:white,p.x+.59*Math.cos(angle),.05+1.15*Math.sin(angle),p.z,.061*pulse,.077*pulse,.055*pulse);
          }
          for(let j=0;j<9;j++){
            const t=u*1.5-j*.06;
            if(t<0||t>1)continue;
            const q=this.spot.copy(p);
            if(cue.end)q.lerp(cue.end,t);
            else {q.x+=Math.cos(j*4)*t*.55;q.z+=Math.sin(j*4)*t*.55;}
            this.coins.add(gold,q.x,.44+Math.sin(t*Math.PI)*(1.2+.22*Math.sin(j)),q.z,.15,.028,.15,0,t*12);
          }
          break;
        case 'district':case 'work':
          if(cue.kind==='district'){
            for(let n=0;n<12;n++){
              const angle=n*Math.PI/6;
              l.add(cream,p.x+.49*Math.cos(angle),.11+.42*pulse,p.z+.49*Math.sin(angle),.045,.063,.045);
            }
          }
          if(cue.kind==='work'){
            a.add(gold,p.x-.33,.48,p.z,.049,.96,.049);
            a.add(gold,p.x,.92,p.z,.92,.056,.052);
            a.add(ink,p.x+.23,.78-.21*u,p.z,.014,.28+.42*u,.014);
            a.add(red,p.x+.23,.64-.42*u,p.z,.18,.124,.16);
            for(const sign of [-1,1]){
              a.add(ink,p.x+sign*.29,.24,p.z+.22,.026,.48,.026);
              a.add(0x96603b,p.x,.28+.13*sign,p.z+.22,.61,.03,.105);
              a.add(ink,p.x+sign*.33,.135,p.z-.2,.09,.18,.08);
              a.add(gold,p.x+sign*.33,.251,p.z-.2,.12,.066,.12);
            }
            for(let j=0;j<6;j++)this.orbs.add(cream,p.x+.36*Math.sin(j),.07+u*.16,p.z+.33*Math.cos(j),.076*pulse,.05,.058);
          }
          for(let j=0;j<10;j++){
            const angle=j*.628;
            l.add(gold,p.x+.43*Math.cos(angle),.08+pulse*(.35+.2*Math.cos(j)),p.z+.43*Math.sin(angle),.027,.058,.027);
          }
          break;
        case 'buy':{
          const y=.83+.5*Math.max(0,1-u*3);
          a.add(cream,p.x,.79,p.z,.52,.025,.37);
          a.add(red,p.x,y,p.z,.17,.061,.16);
          a.add(ink,p.x,y+.078,p.z,.07,.131,.07);
          break;
        }
        case 'bid':
          a.add(0x803c26,p.x,.81+.23*pulse,p.z,.45,.054,.072,0,pulse);
          a.add(gold,p.x-.21*Math.cos(pulse),.81+.23*pulse-.21*Math.sin(pulse),p.z,.128,.26,.127,0,pulse);
          break;
        case 'jail':{
          const x=p.x+1.6*Math.max(0,1-3*u),z=p.z-.56;
          a.add(ink,x,.149,z,.63,.162,.26);
          a.add(cream,x,.279,z,.35,.13,.238);
          for(const d of [-1,1]){
            a.add(ink,x+d*.19,.074,z,.115,.126,.31);
            l.add(Math.sin(u*19)*d>0?red:0x559dff,x+d*.076,.37,z,.11,.064,.124);
          }
          const gate=.39+1.25*Math.max(0,1-3*u)+.054*Math.sin(32*u)*Math.max(0,1-u*1.6);
          for(let j=-2;j<=2;j++)a.add(ink,p.x+j*.17,gate,p.z+.41,.034,.78,.035);
          for(const d of [-1,1])a.add(ink,p.x,gate+d*.32,p.z+.41,.78,.043,.041);
          break;
        }
        case 'case':
          for(let j=0;j<3;j++)a.add(0xb58549,p.x-.27+j*.1,.126,p.z-.21,.092,.22,.141);
          if(u>.3){
            const x=(u-.3)*2.1-.7;
            this.orbs.add(0xa5552a,x,.16,.12,.34,.114,.135);
            a.add(ink,x,.31,.12,.117,.198,.1);
            this.orbs.add(cream,x,.46,.12,.071,.071,.071);
            a.add(cream,x+.09,.42,.12,.04,.19,.04,0,Math.sin(u*32));
          }
          a.add(0x8e4a24,p.x,.11,p.z+.26,.43,.16,.29);
          a.add(0xc2763f,p.x,.21+.12*(1-u),p.z+.23,.44,.07,.29,0,1.3*(1-u));
          break;
        case 'pop':
          for(let j=0;j<54;j++){
            const r=.8*Math.sqrt(u);
            a.add([red,gold,cream,0x299e97][j%4],p.x+r*Math.sin(j),p.y-u*u*2+.28*Math.sin(j),p.z+r*Math.cos(j),.046,.072,.016,j,u*10);
          }
          break;
        case 'win':
          for(let j=-1;j<=1;j++)a.add(j?cream:gold,j*.69,.52,0,.66,j?.37:.69,.6);
          a.add(gold,0,1.04,0,.11,.38,.11);
          this.orbs.add(gold,0,1.31,0,.29,.26,.29);
          for(const j of [-1,1])this.orbs.add(gold,j*.26,1.35,0,.102,.127,.067);
          for(let j=0;j<22;j++){
            const angle=j*.286,x=1.38*Math.cos(angle),z=1.18*Math.sin(angle);
            a.add([red,gold,ink][j%3],x,.55,z,.098,.21,.105);
            this.orbs.add(cream,x,.72+.035*Math.sin(j+elapsed*8),z,.072,.077,.071);
          }
          for(let j=0;j<58;j++){
            const q=(elapsed*.55+j*.133)%1;
            a.add([red,gold,cream][j%3],2*Math.sin(j),2.6-q*2.3,1.55*Math.cos(j),.045,.066,.016,j,q*8);
          }
          for(let j=0;j<4;j++){
            const t=(elapsed*.72+j*.25)%1;
            const x=Math.cos(j*2.7)*2.1,z=Math.sin(j*2.7)*1.8;
            for(let b=0;b<(low?12:38);b++){
              const angle=b*2.4,r=Math.sqrt(t)*(.7+.24*Math.cos(b));
              const size=.034*(1-t);
              l.add([gold,0xff6c50,0x89ffe2,0xfff7ce][j],x+r*Math.cos(angle),
                1.7+r*Math.sin(angle)-t*t,z+.53*t*Math.cos(b*5),size,size,size);
            }
          }
      }
    }
    tokens.forEach((token,i)=>{
      if(!token.mesh.visible||!token.character.reacting&&s.winner!==i)return;
      const id=appearanceOf(s.players[i]).character;
      const p=token.mesh.position;
      const phase=(this.clock*1.65)%1;
      if(id==='mago')for(let j=0;j<8;j++){
        const angle=j*.785+phase*4;
        l.add(gold,p.x+.27*Math.cos(angle),.3+phase*.6,p.z+.27*Math.sin(angle),.019,.025,.019);
      }
      if(id==='chef')a.add(red,p.x+.12,.6+.42*Math.sin(Math.PI*phase),p.z,.14,.03,.13,0,phase*6);
      if(id==='giornalista'&&phase<.12)l.add(0xffffff,p.x,.53,p.z,.12,.12,.12);
      if(s.winner===i)l.add(playerColor(s.players[i]),p.x,.94+.06*Math.sin(this.clock*4),p.z,.09,.045,.09);
    });
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,quality:QualityLevel,night:number,cinema:boolean,focus=0){
    if(quality!=='alta' || this.pressure>=2){
      this.lens?.dispose();this.lens=undefined;
      renderer.render(scene,camera);
      return;
    }
    if(this.lens && this.lens.ultra!==this.ultra){this.lens.dispose();this.lens=undefined;}
    this.lens??=new LakeLens(this.ultra);
    this.lens.render(renderer,scene,camera,this.time,night,cinema?camera.position.length():focus);
  }
  dispose(){
    this.desktopParts?.dispose();
    this.world.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
    this.group.removeFromParent();
    this.insects.geometry.dispose();this.insects.material.dispose();this.insects.dispose();
    this.bank.mesh.geometry.dispose();this.bank.mesh.material.dispose();
    for(const set of this.sets)set.dispose();
    this.lens?.dispose();
  }
}
