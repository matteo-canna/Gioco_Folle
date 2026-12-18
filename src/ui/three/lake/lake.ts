import * as T from 'three';
import { board } from '../../../data';
import type { GameState } from '../../../engine';
import { appearanceOf, playerColor } from '../../characters';
import type { QualityLevel } from '../../quality';
import type { TokenView } from '../pieces';
import { boardSide, spaceCenter, textRotation } from '../layout';
import { shoreline } from './shore';
import { LakeLens } from './lens';

export function prosperity(s:Pick<GameState,'ownership'|'round'|'phase'>){
  if(s.phase==='gameOver')return 1;
  let points=0;
  for(const plot of Object.values(s.ownership)) points+=plot.mortgaged ? .25 : 1+plot.houses*.65;
  return Math.min(1,points/41+Math.min(.25,(s.round-1)*.013));
}

// Piccoli oggetti raggruppati per materiale, riutilizzati fra un turno e il successivo.
function batch(shape:T.BufferGeometry,material:T.Material,capacity:number){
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

type Cue={kind:'rent'|'buy'|'bid'|'pass'|'jail'|'case'|'district'|'work'|'win',at:number,point:T.Vector3,end?:T.Vector3};
const cream=0xffebbd,red=0xc53222,gold=0xffbd3b,ink=0x20343c;
export class Lake {
  private bank=shoreline(boardSide()+2.04);
  private fixtures=batch(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.6}),1100);
  private actors=batch(new T.BoxGeometry(),new T.MeshLambertMaterial(),380);
  private lights=batch(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),580);
  private coins=batch(new T.CylinderGeometry(.5,.5,1,16),new T.MeshStandardMaterial({metalness:.4,roughness:.27,emissive:0x633100}),32);
  private sets=[this.fixtures,this.actors,this.lights,this.coins];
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
          board.spaces.forEach((x,j)=>{if(district.includes(x))this.cue('district',spaceCenter(j));});
        }
      }
      if(motion&&old&&plot.houses>old.houses){
        this.cue('work',center);

      }
      for(const side of [-1,1]){
        add(plot.mortgaged?0x706c70:owner,side*.305,.039,.885,.136,.11,.21);
        add(cream,side*.305,.112,.885,.155,.035,.23);
      }
      if(plot.mortgaged){
        add(red,0,.3,.76,.36,.069,.03);
      }else if(plot.houses>=2){
        for(const side of [-1,1]){
          add(0x17593c,side*.32,.24,.89,.074,.25,.085);
          if(plot.houses>=3)add(0x459450,side*.32,.355,.89,.052,.11,.055);
          if(plot.houses>=4)add(cream,side*.26,.24,.99,.038,.45,.037);
        }
        if(plot.houses===5)add(gold,0,.49,.96,.6,.042,.08);
      }
    });
    b.finish();
  }
  get active(){return this.cues.length>0 || this.depress.size>0;}
  land(index:number){
    this.depress.set(index,this.clock);
  }
  skip(){
    this.cues.length=0;

    for(const i of this.depress.keys())this.tiles[i].position.y=-.068;
    this.depress.clear();
  }
  step(dt:number,playDt:number,still:boolean,night:number,quality:QualityLevel,tokens:TokenView[],s:GameState|null,raining:boolean,moving=false){
    if(!s)return;
    const low=quality==='bassa';
    if(still)this.skip();
    else {this.time+=dt;this.clock+=playDt; if(moving) for(const cue of this.cues)cue.at+=playDt;}
    if(this.previousRain&&!raining&&!still)this.rainbowUntil=this.time+10;
    this.previousRain=raining;
    const a=this.actors,l=this.lights,k=this.coins,time=this.time;
    a.mesh.count=l.mesh.count=k.mesh.count=0;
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
    for(const set of [a,l,k])set.finish();
  }
  private effects(tokens:TokenView[],s:GameState,low:boolean){
    const l=this.lights,a=this.actors;
    for(let i=this.cues.length-1;i>=0;i--){
      const cue=this.cues[i],p=cue.point;
      const elapsed=this.clock-cue.at;
      const u=elapsed/(cue.kind==='win'?6:cue.kind==='case'?1.8:1.15);
      if(u>=1){this.cues.splice(i,1);continue;}
      const pulse=Math.sin(Math.PI*u);
      switch(cue.kind){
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
        case 'jail':
          for(let j=-2;j<=2;j++)a.add(ink,p.x+j*.17,.39+1.25*Math.max(0,1-3*u),p.z+.41,.034,.78,.035);
          break;
        case 'case':
          a.add(0x8e4a24,p.x,.11,p.z+.26,.43,.16,.29);
          a.add(0xc2763f,p.x,.21+.12*(1-u),p.z+.23,.44,.07,.29,0,1.3*(1-u));
          break;
        case 'win':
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
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,quality:QualityLevel,night:number,cinema:boolean){
    if(quality!=='alta'){
      this.lens?.dispose();this.lens=undefined;
      renderer.render(scene,camera);
      return;
    }
    this.lens??=new LakeLens();
    this.lens.render(renderer,scene,camera,this.time,night,cinema?camera.position.length():0);
  }
  dispose(){
    this.group.removeFromParent();
    this.bank.mesh.geometry.dispose();this.bank.mesh.material.dispose();
    for(const set of this.sets)set.dispose();
    this.lens?.dispose();
  }
}
