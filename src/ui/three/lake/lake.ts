import * as T from 'three';
import { board } from '../../../data';
import type { GameState } from '../../../engine';
import { appearanceOf, playerColor } from '../../characters';
import type { QualityLevel } from '../../quality';
import type { TokenView } from '../pieces';
import { boardSide, spaceCenter, textRotation } from '../layout';
import { shoreline } from './shore';
import type {City} from '../city';
import {village} from './life';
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
  mesh.frustumCulled=false;
  const obj=new T.Object3D(), color=new T.Color();
  mesh.setColorAt(0,color);
  mesh.count=0;
  return {
    mesh,
    add(c:number|string,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,tilt=0){
      if(mesh.count>=capacity)return;
      obj.position.set(x,y,z);
      obj.rotation.set(0,yaw,tilt,'YXZ');
      obj.scale.set(w,h,d);
      obj.updateMatrix();
      mesh.setMatrixAt(mesh.count,obj.matrix);
      mesh.setColorAt(mesh.count++,color.set(c));
    },
    finish(){mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor!.needsUpdate=true;},
    dispose(){mesh.dispose();shape.dispose();material.dispose();}
  };
}

type Cue={kind:'rent'|'buy'|'bid'|'pass'|'jail'|'case'|'district'|'work'|'win'|'pop'|'cash'|'wallet',at:number,point:T.Vector3,end?:T.Vector3};
const white=0xffeed4,green=0x287459,cream=0xffebbd,red=0xc53222,gold=0xffbd3b,ink=0x20343c;
export class Lake {
  private bank=shoreline(boardSide()+2.04);
  private fixtures=batch(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.6}),1100);
  private actors=batch(new T.BoxGeometry(),new T.MeshLambertMaterial(),900);
  private lights=batch(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),580);
  private coins=batch(new T.CylinderGeometry(.5,.5,1,16),new T.MeshStandardMaterial({metalness:.4,roughness:.27,emissive:0x633100}),32);
  private orbs=batch(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial(),420);
  private sets=[this.orbs,this.fixtures,this.actors,this.lights,this.coins];
  private lens?:LakeLens;
  private activity=0;
  private time=0;
  private clock=0;
  private cues:Cue[]=[];
  private depress=new Map<number,number>();

  private group=new T.Group();
  private previousRain=false;
  private rainbowUntil=0;
  private visibleLights=0;
  private chimneys:T.Vector3[]=[];
  private readonly origin=new T.Vector3();
  private readonly spot=new T.Vector3();
  constructor(scene:T.Scene,private tiles:T.Mesh[]){
    this.group.add(this.bank.mesh,...this.sets.map(s=>s.mesh));
    scene.add(this.group);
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
      if(s.phase==='gameOver'&&prev.phase!=='gameOver')this.cue('win',this.origin);
      if(s.auction&&!s.auction.secret&&prev.auction?.highestBid!==s.auction.highestBid){
        const lot=board.spaces.findIndex(x=>x.id===s.auction?.spaceId);
        if(lot>=0)this.cue('bid',spaceCenter(lot));
      }
    }
    const b=this.fixtures;
    b.mesh.count=0;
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
            this.cues[this.cues.length-1].at+=district.indexOf(x)*.16;
          }});
        }
      }
      if(motion&&old&&plot.houses>old.houses){
        this.cue('work',center);

      }
      for(const side of [-1,1]){
        add(plot.mortgaged?0x706c70:owner,side*.305,.039,.885,.136,.11,.21);
        add(cream,side*.305,.112,.885,.155,.035,.23);
      }
      const districtIndex=board.groups.findIndex(g=>g.id===space.group);
      const paint=board.groups[districtIndex]?.color??cream;
      if(plot.houses>0){
        const height=.18+districtIndex*.029;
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
          add(cream,0,.45,.92,.55,.09,.26);
          add(0x36d5dd,0,.501,.92,.39,.015,.19);
          add(gold,0,.43,.777,.49,.052,.026);
          for(let j=0;j<5;j++)add(cream,j*.092-.18,.46,.76,.026,.061,.02);
        }
      }
    });
    b.finish();
  }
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
    const low=quality==='bassa';
    if(still)this.skip();
    else {this.time+=dt;this.clock+=playDt; if(moving) for(const cue of this.cues)cue.at+=playDt;}
    if(this.previousRain&&!raining&&!still)this.rainbowUntil=this.time+10;
    this.previousRain=raining;
    const a=this.actors,l=this.lights,k=this.coins,time=this.time;
    a.mesh.count=l.mesh.count=k.mesh.count=this.orbs.mesh.count=0;
    if(!low && city?.ground){
      village(a,l,this.orbs,time,s.round,night,raining,still,city.ground,city.vessels,phase);
      this.promenade(time,night);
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
      this.tiles[index].position.y=-.068-.029*Math.sin(u*Math.PI)*(1-u);
      if(u===1)this.depress.delete(index);
    }

    const lamps=this.bank.lamps;
    this.visibleLights=lamps.length*T.MathUtils.smoothstep(night,.14,.67);
    for(let i=0;i<this.visibleLights;i++){
      const p=lamps[(i*13)%lamps.length];
      l.add(0xffdf8d,p.x,p.y,p.z,.065,.076,.065);
    }
    if(!low){
      for(const [i,route] of this.bank.walks.entries()){
        const count=2+Math.floor(this.activity*7);
        for(let j=0;j<count;j++){
          const phase=time*(.17+.02*(j%3))+j*2.39+i;
          const p=this.spot.lerpVectors(route[0],route[1],.5+.48*Math.sin(phase));
          const y=p.y+.009*Math.abs(Math.sin(phase*28));
          a.add([red,0x29667e,gold,0x359079][j%4],p.x,y+.088,p.z,.083,.15,.07);
          a.add(0xfac992,p.x,y+.2,p.z,.081,.083,.082);
        }
      }
      if(night>.35){
        for(let j=0;j<44;j++){
          const x=Math.sin(j*18.6)*3.8,z=Math.cos(j*2.38)*3.9;
          const r=.017*night*(.55+.45*Math.sin(time*2.7+j));
          l.add(0xffef91,x+.19*Math.sin(time+j),.48+.12*Math.sin(time*1.83+j),z,r,r,r);
        }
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
    if(!still && !moving)this.effects(tokens,s,low);
    for(const set of [a,l,k,this.orbs])set.finish();
  }
  private promenade(t:number,night:number){
    const a=this.actors,l=this.lights,o=this.orbs;
    for(const [i,p] of this.bank.lamps.entries()){
      if(i%12<4)continue;
      const yaw=Math.floor(i/12)*Math.PI/2+.09*(Math.floor(i/12)-1.5);
      const x=Math.cos(yaw),z=-Math.sin(yaw);
      for(const d of [-.068,.068])a.add(i%2?red:white,p.x+x*d,p.y,p.z+z*d,.033,.23,.023,yaw);
      const offset=.04*Math.sin(t+i);
      if(i%3===0)a.add(ink,p.x+x*offset,p.y,p.z+z*offset,.055,.16,.03,yaw);
      else if(night>.35)l.add(i%2?0x91ceff:gold,p.x,p.y-.04,p.z,.054,.037,.023,yaw);
    }
    const p=this.bank.walks[0][0];
    const y=p.y+.15;
    o.add(green,p.x,y,p.z,.084,.13,.08);
    o.add(white,p.x,y+.14,p.z,.073,.073,.073);
    a.add(ink,p.x+.23,y+.15,p.z,.024,.59,.024,0,-.96);
    const lift=Math.max(0,Math.sin(t*.38))**8;
    a.add(ink,p.x+.48,y+.05+lift*.16,p.z,.009,.52-lift*.32,.009);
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
        case 'rent': case 'pass':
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
          for(let j=-2;j<=2;j++)a.add(ink,p.x+j*.17,.39+1.25*Math.max(0,1-3*u),p.z+.41,.034,.78,.035);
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
    if(quality!=='alta'){
      this.lens?.dispose();this.lens=undefined;
      renderer.render(scene,camera);
      return;
    }
    this.lens??=new LakeLens();
    this.lens.render(renderer,scene,camera,this.time,night,cinema?camera.position.length():focus);
  }
  dispose(){
    this.group.removeFromParent();
    this.bank.mesh.geometry.dispose();this.bank.mesh.material.dispose();
    for(const set of this.sets)set.dispose();
    this.lens?.dispose();
  }
}
