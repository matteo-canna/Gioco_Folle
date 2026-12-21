import {cableway} from './gondola';
import {mechanisms,mill,wheel} from './mechanisms';
import {charts,terrace} from './terrace';
import {isles,observatory,crystalLight,mountainSky,waterfalls} from './horizon';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Due lotti statici: roccia illuminata e inserti luminosi.
export function realm(side:number,seconds={value:0},dark={value:0},fallback?:T.Group){
  // Solo su Mac separiamo gli oggetti sostituibili dalle altre geometrie.
  // Sul web restano nei due lotti originali.
  const backupStone:T.BufferGeometry[]=[],backupLights:T.BufferGeometry[]=[];
  let replaceable=false;
  const cliffs:T.BufferGeometry[]=[],glass:T.BufferGeometry[]=[],islands:T.BufferGeometry[]=[],beacons:T.BufferGeometry[]=[];
  let cliff=false;
  let island=-1;
  const root=new T.Group(),solid:T.BufferGeometry[]=[],lit:T.BufferGeometry[]=[];
  const shapes=[new T.BoxGeometry(),new T.DodecahedronGeometry(1),new T.ConeGeometry(1,1,7),new T.CylinderGeometry(.34,1,1,9),new T.LatheGeometry([new T.Vector2(0,-.55),new T.Vector2(.91,-.44),new T.Vector2(.83,.46),new T.Vector2(0,.92)],6)];
  function add(shape:number,tint:number,x:number,y:number,z:number,w:number,h:number,d:number,glow=false,turn=0,tilt=0){
    const src=shapes[shape],g=src.index?src.toNonIndexed():src.clone();
    g.scale(w,h,d).rotateZ(tilt).rotateY(turn).translate(x,y,z);
    const color=new T.Color(tint),n=g.attributes.position.count;
    const a=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++){
      const light=glow?1:.81+.17*g.attributes.normal.getY(i)+.08*Math.sin(17*g.attributes.position.getY(i));
      a.setXYZ(i,color.r*light,color.g*light,color.b*light);
    }
    g.setAttribute('color',a);
    if(island>=0)g.setAttribute('phase',new T.BufferAttribute(new Float32Array(n).fill(island),1));
    if(fallback && cliff)cliffs.push(g);
    else if(fallback && replaceable)(glow?backupLights:backupStone).push(g);
    else (island>=0?(glow?beacons:islands):shape===4&&w>.1?glass:glow?lit:solid).push(g);
  }
  const gems=[0x55cbff,0xff66af,0xffae51,0xa186ff,0x37ebb1];
  const centers:{x:number,z:number,hue:number}[]=[];
  const rim=side/2+1.5;
  root.add(terrace(side),mechanisms(seconds,fallback));
  if(typeof document!=='undefined')root.add(charts(side));
  cableway(add);
  // Fondo scuro delle fughe fra i conci.
  add(0,0x302b33,0,-.52,0,side+3.74,.34,side+3.74);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    for(let j=-7;j<7;j++){
      const x=j*c+rim*s,z=rim*c-j*s;
      if(j===-7 || Math.abs(j)===3 || j===6){
        const hue=gems[(j+7+2*i)%5];
        centers.push({x,z,hue});
        for(let k=0;k<8;k++){
          const b=k*2.4,r=.28+.13*Math.cos(k*11+j);
          add(1,k%3?0x5d7141:0x444541,x+r*Math.cos(b),-.043,z+r*Math.sin(b),.163,.111,.145,false,b);
        }
        for(let k=-1;k<=1;k++){
          const h=(k?.38:.62)*(1+.22*Math.cos(i*13+j*3+k));
          const u=x+k*.205*c,v=z-k*.205*s;
          add(4,hue,u,h*.5,v,.156,h,.147,true,a,-k*.36);
          add(4,hue,u,h*.47,v,.091,h*.82,.088,true,a,-k*.36);
          add(4,0xfffcf4,u,h*.58,v,.036,h*.58,.036,true,a,-k*.36);
        }
      }else if(j===0){
        // Sigillo in ottone al centro delle due carte nautiche.
        add(1,0x673226,x,-.047,z,.286,.06,.286);
        add(1,0xb86c32,x,-.022,z,.23,.053,.23);
        for(let k=0;k<4;k++)add(0,0xffce73,x,.031,z,k%2?.236:.369,.016,.028,true,k*.7854);
      }else if(Math.abs(j)>1){
        const hue=i%2?0xffc777:0x6bbdcc;
        let y=0;
        for(let k=0;k<9;k++){
          const next=k===8?0:.15*Math.sin(2.5*k+j*11+i);
          const along=(k-4)/9,across=(y+next)/2;
          const px=x+c*along+s*across,pz=z-s*along+c*across;
          add(0,hue,px,-.069,pz,Math.hypot(1/9,next-y)+.01,.009,.018,true,a-Math.atan2(next-y,1/9));
          if(k===2||k===6)add(0,hue,px+s*.074,-.068,pz+c*.074,.17,.011,.014,true,a+1.12);
          y=next;
        }
      }
    }
  }
  replaceable=true;
  // Viadotto circolare con traversine, arcate e due binari continui.
  for(let i=0;i<144;i++){
    const a=i*Math.PI/72,c=Math.cos(a),s=Math.sin(a);
    add(0,0x645358,3.54*s,.91,3.54*c,.162,.076,.24,false,a);
    for(const r of [3.47,3.61])add(0,0xb7b5af,r*s,.965,r*c,.166,.024,.021,false,a);
    if(i%6===0){
      add(0,0x887567,3.54*s,.45,3.54*c,.16,.9,.2,false,a);
      add(0,0xb49b7c,3.54*s,.80,3.54*c,.34,.15,.23,false,a);
    }
  }
  // Archi in conci radiali fra i piloni.
  for(let i=0;i<24;i++)for(let j=0;j<11;j++){
    const t=(j+.5)*Math.PI/11,b=(i+.5)*Math.PI/12+.114*Math.cos(t);
    add(0,j===5?0xcbb89a:0x998474,3.54*Math.sin(b),.44+.36*Math.sin(t),3.54*Math.cos(b),.14,.11,.21,false,b,t-Math.PI/2);
  }
  for(const z of [-.22,.22]){
    const x=3.54;
    for(let j=0;j<12;j++){
      const t=(j+.5)*Math.PI/12;
      add(0,0x645768,x+.21*Math.cos(t),1.25+.21*Math.sin(t),z,.072,.10,.46,false,0,t-Math.PI/2);
    }
    for(const k of [-1,1])add(0,0x726160,x+k*.21,1.08,z,.095,.35,.46);
  }
  // Mulino sul poggio. La ruota più in basso pesca nella cala fra le arcate.
  const {x:mx,z:mz,angle:ma}=mill;
  add(1,0x657343,mx,.24,mz,.58,.24,.63);
  add(3,0xeccba0,mx,.73,mz,.36,.95,.36);
  add(2,0xa34232,mx,1.31,mz,.287,.38,.287);
  for(let j=0;j<8;j++){
    const a=ma+j*Math.PI/4;
    add(0,0x643a2c,mx+.216*Math.sin(a),.89,mz+.216*Math.cos(a),.184,.048,.077,false,a);
    add(0,0x285365,mx+.26*Math.sin(a),.67,mz+.26*Math.cos(a),.071,.119,.039,false,a);
  }
  replaceable=false;
  for(const d of [-1,1]){
    const x=wheel.x+d*.16*Math.sin(wheel.angle),z=wheel.z+d*.16*Math.cos(wheel.angle);
    add(0,0x6a4830,x,.265,z,.063,.411,.061,false,wheel.angle);
    add(0,0xc79962,x,.396,z,.133,.067,.068,false,wheel.angle);
  }
  replaceable=true;
  // Piedi della montagna e conifere attorno al villaggio, lontano dai binari.
  for(let i=0;i<30;i++){
    const a=i*2.4,r=.63+.33*Math.sin(i*18);
    const x=-2.9+r*Math.sin(a),z=.031+r*Math.cos(a);
    if(Math.abs(Math.hypot(x,z)-3.54)<.21)continue;
    const h=.3+.36*Math.sin(13*i)**2;
    add(1,i%2?0x585646:0x688047,x,.21,z,.28,.22,.21,false,a);
    add(2,0x1e4737,x,.29+h*.49,z,.151,h,.151);
    add(2,i%2?0x376b46:0x527447,x,.35+h*.62,z,.115,h*.81,.115);
  }
  // Sentiero fra le pendici e la riva, rocce e fiori.
  for(let i=0;i<64;i++){
    const a=i*2.4,r=.78+.23*Math.sin(i*17),x=.8+r*Math.cos(a),z=2.52+r*Math.sin(a);
    add(1,i%3?0x795b47:0x607041,x,.24,z,.135,.138,.108,false,a);
    if(i%3===0)add(1,i%2?0xffab7b:0xfeefa1,x,.394,z,.042,.053,.042);
  }
  for(let i=0;i<64;i++){
    const t=i/64;
    add(1,0xc3a571,-3.18+t*2,.26,1.52+.28*Math.sin(t*7),.059,.024,.094,false,t);
  }
  // Cratere, colate che seguono il pendio e crinale innevato.
  add(3,0x58413c,.8,.68,2.52,.88,1.28,.88);
  for(let i=0;i<14;i++){
    const a=(i+.5)*Math.PI/7;
    const r=.58+.045*Math.sin(i*7);
    add(3,i%2?0x563a37:0x714b3d,.8+r*Math.cos(a),.75,2.52+r*Math.sin(a),.165,1.06,.174,false,-a,.39);
  }
  add(1,0xff671f,.8,1.31,2.52,.31,.06,.31,true);
  for(let i=0;i<22;i++){
    const a=i*Math.PI/11;
    add(1,0x443336,.8+.28*Math.sin(a),1.32+.028*Math.sin(i*4),2.52+.28*Math.cos(a),.069,.074,.068);
  }
  for(let j=0;j<7;j++){
    const a=j*.897;
    for(let k=0;k<10;k++){
      const r=.295+.05*k,b=a+.044*Math.sin(k*2+j);
      add(1,k<4?0xffbe40:0xff5421,.8+r*Math.cos(b),1.31-k*.11,2.52+r*Math.sin(b),.034,.115,.034,true);
    }
  }
  for(let i=0;i<7;i++){
    const x=2.42+.55*Math.sin(i*4),z=-2.95+i*.46,h=1.05+.73*Math.sin(i*1.6)**2;
    const ridge=new T.CylinderGeometry(.015,1,1,13,9,true).toNonIndexed();
    const pos=ridge.attributes.position;
    for(let j=0;j<pos.count;j++){
      const u=pos.getY(j)+.5,b=Math.atan2(pos.getX(j),pos.getZ(j));
      const r=(1-u)*(.68+.09*Math.sin(b*5+i)+.065*Math.cos(9*b+u*5));
      pos.setXYZ(j,x+r*Math.sin(b)+.19*u*Math.cos(i),.18+h*u,z+r*Math.cos(b));
    }
    ridge.computeVertexNormals();
    const tint=new T.BufferAttribute(new Float32Array(pos.count*3),3);
    for(let j=0;j<pos.count;j++){
      const u=(pos.getY(j)-.18)/h,ny=ridge.attributes.normal.getY(j);
      const snow=T.MathUtils.smoothstep(u+ny*.48+.09*Math.cos(17*pos.getX(j)),.56,.84);
      const seam=Math.sin(42*u+pos.getX(j)*5+pos.getZ(j)*3);
      const col=new T.Color(0x536079).multiplyScalar(.84+.14*seam+.1*ny).lerp(new T.Color(0xf6fbff),snow);
      tint.setXYZ(j,col.r,col.g,col.b);
    }
    ridge.setAttribute('color',tint);
    (fallback?backupStone:solid).push(ridge);
  }
  // Nevai ai piedi delle creste, abeti a strati e torre di guardia.
  for(let i=0;i<18;i++){
    const a=2.4*i;
    add(1,i%3?0xe9f3ff:0xb8cfe1,2.52+.78*Math.sin(a),.24,-1.58+1.27*Math.cos(a),.56,.19,.53,false,a);
  }
  for(const [x,z,h] of [[3.79,-1.47,.96],[3.48,-1.88,.69],[3.93,-1.87,.52]]){
    add(0,0x90869a,x,.29+h/2,z,.24,h,.24);
    add(0,0xdac6b3,x,h+.27,z,.31,.16,.31);
    add(2,0x614177,x,h+.61,z,.245,.56,.245);
    for(const k of [-1,1]){
      add(0,0xffd989,x+.123*k,h+.02,z,.01,.14,.065,true);
      add(0,0xffd989,x,h+.02,z+.123*k,.065,.14,.01,true);
    }
    add(4,0xffcf77,x,h+.91,z,.045,.093,.045,true);
  }
  for(let i=0;i<40;i++){
    const a=i*2.4,r=.78+.33*Math.sin(i*12),x=2.48+r*Math.sin(a),z=-1.52+1.57*r*Math.cos(a);
    const y=.53+.13*Math.sin(i*9);
    add(2,0x1d5152,x,y,z,.135,.58,.135);
    add(2,0xd1e7fc,x,y+.046,z,.129,.505,.129);
    add(2,0x275052,x,y+.12,z,.114,.34,.114);
    add(2,0xf6fcff,x,y+.21,z,.116,.34,.116);
  }
  for(let i=0;i<11;i++){
    const a=i*2.4,r=Math.sqrt(i)*.28,x=-1.64+r*Math.cos(a),z=-1.42+r*Math.sin(a),h=2.28-r*1.38;
    add(0,0x36536a,x,h/2,z,.28,h,.29,false,.75);
    for(let j=0;j<4;j++)add(0,gems[(i+j)%5],x+.173*Math.sin(.75+j*1.57),h*.55,z+.173*Math.cos(.75+j*1.57),.017,h*.76,.017,true,.75);
    for(let j=0;j<3;j++)add(0,gems[i%5],x,h*(.78+j*.08),z,.29,.019,.3,true,.75);
    // Bande di finestre integrate nei lotti statici.
    for(let j=0;j<4;j++){
      const a=.75+j*Math.PI/2;
      for(let f=1;f<=4;f++){
        add(0,(i+j+f)%3?0xffd791:0x567695,x+.146*Math.sin(a),h*(.15+f*.115),z+.146*Math.cos(a),.18,.026,.008,true,a);
      }
    }
    // Sagome a gradoni, terrazza e antenna sulla torre centrale.
    add(0,0x295169,x,h+.026,z,.24,.103,.25,false,.75);
    add(0,gems[(i+2)%5],x,h+.084,z,.222,.019,.221,true,.75);
    if(i%3===0){
      add(0,0x48677f,x,h+.158,z,.16,.151,.16,false,.75);
      add(0,0xecdeba,x,h+.289,z,.021,.267,.021,true);
      add(4,0xff877d,x,h+.418,z,.035,.057,.035,true);
    }
  }
  replaceable=false;
  for(const isle of isles){
    const {x,y,z,phase:i}=isle;
    island=i;
    cliff=true;
    // Basalto, placche di muschio e speroni sotto le isole.
    add(2,0x463d50,x,y-1.6,z,1.52,3.3,1.52,false,0,Math.PI);
    for(let j=0;j<12;j++){
      const b=j*Math.PI/6,h=.78+.49*Math.sin(i*31+j*4);
      const u=x+1.06*Math.sin(b),v=z+1.06*Math.cos(b);
      add(3,j%2?0x655663:0x544856,u,y-h*.75,v,.52,1.85*h,.56,false,b,Math.PI+.19);
      add(1,j%3?0x58683f:0x839b54,u,y+.02,v,.63,.32,.6,false,b);
    }
    add(1,0x689359,x,y,z,1.72,.45,1.72);
    for(let j=0;j<12;j++){
      const b=j*2.4+.2*i;
      const u=x+1.24*Math.sin(b),v=z+1.24*Math.cos(b);
      if(Math.hypot(u,v)<Math.hypot(x,z)-.93)continue;
      const h=.29+.5*Math.sin(i+j*6.9)**2;
      add(2,0x214746,u,y+.21+h*.5,v,.26,h,.26);
      add(2,j%2?0x396559:0x507458,u,y+.26+h*.65,v,.193,h*.87,.193);
    }
    cliff=false;
    if(isle===observatory){
      add(3,0x756459,x,y+.71,z,.73,1.04,.73);
      add(1,0x215863,x,y+1.2,z,.49,.3,.49);
      add(1,0xffcb71,x,y+1.95,z,.24,.24,.24,true);
      continue;
    }
    if(i%3===0){
      for(let j=0;j<5;j++){
        const d=j*2.4,r=.31*Math.sqrt(j),h=1.28-.17*j;
        add(4,gems[(j+i)%5],x+r*Math.sin(d),y+.32+.41*h,z+r*Math.cos(d),.19,h,.19,true,d,.08*j);
      }
      continue;
    }
    if(i%3===2){
      for(let j=0;j<7;j++){
        const u=x+.6*Math.sin(j*2.4),v=z+.5*Math.cos(j*2.4);
        const h=.81+.52*Math.sin(i*7+j);
        add(3,j%2?0x455258:0x64514f,u,y+h*.54,v,.29,h,.3);
        add(1,0x718e4f,u,y+h+.05,v,.26,.14,.25);
        add(2,0x275549,u,y+h+.26,v,.16,.51,.17);
      }
      continue;
    }
    for(const k of [-1,1]){
      add(0,0xe9b986,x+k*.46,y+.81,z,.28,1.22,.28);
      add(2,0x5b417d,x+k*.46,y+1.69,z,.28,.66,.28);
      add(0,0xffdb8a,x+k*.46,y+1.13,z,.295,.13,.295,true);
    }
    add(0,0xecc394,x,y+.74,z,.73,1,.62);
    add(2,0x90345a,x,y+1.54,z,.64,.65,.64);
    add(0,0xffca65,x,y+.87,z,.76,.14,.65,true);
  }
  if(fallback){
    for(const list of [backupStone,backupLights]){
      const material=list===backupStone?new T.MeshLambertMaterial({vertexColors:true,flatShading:true}):new T.MeshBasicMaterial({vertexColors:true});
      fallback.add(new T.Mesh(mergeGeometries(list)!,material));
      for(const g of list)g.dispose();
    }
    root.add(fallback);
  }
  for(const list of [solid,lit,glass,islands,beacons,cliffs]){
    if(!list.length)continue;
    const mesh=new T.Mesh(mergeGeometries(list)!,list===glass?new T.MeshPhongMaterial({transparent:true,opacity:.73,vertexColors:true,flatShading:true,shininess:85,depthWrite:false}):list===lit||list===beacons?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
    mesh.userData.fixedLake=list===solid||list===lit;
    if(list===glass){
      // La luce percorre le facce dei prismi senza muoverne il basamento.
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.seconds=seconds;
        shader.vertexShader='uniform float seconds;\n'+shader.vertexShader.replace('#include <color_vertex>', `
          #include <color_vertex>
          float phase=3.1*position.x+2.7*position.z;
          float pulse=.5+.5*cos(seconds*1.73+phase-position.y*5.);
          vColor.rgb*=.8+1.23*pulse*pulse;
        `);
      };
    }
    if(list===islands||list===beacons||list===cliffs){
      mesh.material.onBeforeCompile=shader=>{
        shader.uniforms.seconds=seconds;
        shader.vertexShader='attribute float phase; uniform float seconds;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=.21*sin(seconds*.54+phase*2.4);');
      };
    }
    ((list===cliffs||list===glass)&&fallback?fallback:root).add(mesh);
    for(const g of list)g.dispose();
  }
  for(const g of shapes)g.dispose();
  root.add(mountainSky(dark),waterfalls(seconds,dark),crystalLight(centers,seconds));
  return root;
}
