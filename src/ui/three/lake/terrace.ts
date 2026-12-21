import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Una lastra per concio, coi quattro angoli scheggiati a distanze diverse.
// I bordi esterni scendono nella nebbia, quelli interni passano sotto le caselle.
export function terrace(side:number){
  const half=side/2,steps=Math.round(half+.5);
  const position:number[]=[],color:number[]=[],uv:number[]=[];
  const base=new T.Color(),local=new T.Vector3();
  const palette=[0x675f5a,0x635f62,0x686467,0x716966,0x59595d,0x5c585b];
  let seed=729;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    for(let row=0;row<2;row++)for(let j=-steps-row;j<steps+row;j++){
      const radius=half+.5+row;
      const h=row?-.074-random()*.034:-.021;
      const edge=[
        [-.495,-.46+random()*.12],[-.44+random()*.13,-.495],
        [.43-random()*.13,-.495],[.495,-.445+random()*.12],
        [.495,.44-random()*.12],[.44-random()*.12,.495],
        [-.43+random()*.12,.495],[-.495,.44-random()*.12]
      ];
      base.setHex(palette[Math.floor(random()*palette.length)]);
      const bottom=-.8-random()*.17;
      const rings=[[.69,bottom,.28],[1,-.54,.56],[1,h-.057,.73],[.92,h,1]];
      function vertex(k:number,ring:number){
        const [scale,y,light]=rings[ring];
        const [u,v]=k<0?[0,0]:edge[k%8];
        const x=j+scale*u,z=radius+scale*v;
        local.set(c*x+s*z,y,c*z-s*x);
        position.push(local.x,y,local.z);
        const shade=light*(k<0?1.18:.89+.13*Math.cos(j+k));
        color.push(base.r*shade,base.g*shade,base.b*shade);
        uv.push((x+y*.6)/2,(z+y*.8)/2);
      }
      for(let k=0;k<8;k++){
        vertex(-1,3);vertex(k+1,3);vertex(k,3);
        for(let l=0;l<3;l++){
          vertex(k,l);vertex(k,l+1);vertex(k+1,l);
          vertex(k+1,l);vertex(k,l+1);vertex(k+1,l+1);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  // Grana e licheni, preparati una volta sola. Campionamento periodico senza giunte.
  const n=256,pixels=new Uint8Array(n*n*4);
  const noise=Float32Array.from({length:n*n},random);
  function sample(x:number,y:number,scale:number){
    const u=x/scale,v=y/scale;
    const a=Math.floor(u),b=Math.floor(v),t=u-a,w=v-b;
    const at=(i:number,j:number)=>noise[(i*scale%n)+(j*scale%n)*n];
    return (at(a,b)*(1-t)+at(a+1,b)*t)*(1-w)+(at(a,b+1)*(1-t)+at(a+1,b+1)*t)*w;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const index=y*n+x,grain=noise[index];
    const l=sample(x,y,32)*.45+sample(x,y,8)*.26+sample(x,y,4)*.1+.19*grain;
    const moss=T.MathUtils.smoothstep(l,.68,.89);
    const v=118+112*l+24*grain;
    pixels[index*4]=v-54*moss;
    pixels[index*4+1]=v;
    pixels[index*4+2]=v-117*moss;
    pixels[index*4+3]=255;
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  const mat=new T.MeshLambertMaterial({vertexColors:true,map});
  mat.addEventListener('dispose',()=>map.dispose());
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-arenaria';
  mesh.userData.fixedLake=true;
  return mesh;
}

// Una piccola carta nautica incisa sulla pergamena. Il disegno è locale
// alla superficie, comprese le volute in rilievo alle due estremità.
export function charts(side:number){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=352;
  const pen=canvas.getContext('2d')!;
  const paper=pen.createRadialGradient(252,166,45,256,172,286);
  paper.addColorStop(0,'#ffe8ae');paper.addColorStop(.7,'#efbf7b');paper.addColorStop(1,'#995327');
  pen.fillStyle=paper;pen.fillRect(0,0,512,352);
  for(let i=0;i<3200;i++){
    pen.fillStyle=i%2?'#78422520':'#ffffed46';
    pen.fillRect(256+256*Math.sin(i*139),176+176*Math.cos(i*31),1+i%5,1.3);
  }
  pen.strokeStyle='#93552d';pen.lineWidth=3;
  pen.strokeRect(93,20,326,312);
  pen.lineWidth=1.5;pen.strokeRect(100,27,312,298);
  pen.lineWidth=4;pen.strokeStyle='#70412b';
  for(let i=0;i<3;i++){
    const x=172+i*58,y=i===1?70:98;
    pen.beginPath();
    pen.moveTo(x-43,173);pen.lineTo(x,y);pen.lineTo(x+49,173);
    pen.moveTo(x-18,y+32);pen.lineTo(x-6,y+25);pen.lineTo(x+1,y+36);pen.lineTo(x+14,y+23);
    pen.stroke();
  }
  for(let i=0;i<5;i++){
    pen.beginPath();
    for(let x=132;x<284-i*10;x+=3)pen.lineTo(x,193+i*12+4*Math.sin(x*.17+i*.65));
    pen.stroke();
  }
  pen.fillStyle='#784126';
  pen.textAlign='center';pen.font='bold 34px Georgia, serif';
  pen.fillText('LAGO',209,296);
  pen.translate(337,230);pen.beginPath();pen.arc(0,0,42,0,Math.PI*2);pen.stroke();
  for(let i=0;i<8;i++){
    pen.rotate(Math.PI/4);pen.beginPath();
    pen.moveTo(0,0);pen.lineTo(9,-9);pen.lineTo(0,i%2?-66:-36);pen.fill();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const parts:T.BufferGeometry[]=[];
  for(let i=0;i<4;i++)for(const d of [-1,1]){
    const g=new T.PlaneGeometry(1.59,.84,72,8);
    const p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),z=-p.getY(j);
      const u=Math.max(0,Math.abs(x)-.54);
      const phi=u*23;
      const curl=.075*(1-.28*u/.255);
      p.setXYZ(j,u>0?Math.sign(x)*(.54+curl*Math.sin(phi)):x,
        -.043+curl*(1-Math.cos(phi))+.009*Math.sin(x*13+z*2),z);
    }
    g.computeVertexNormals();
    g.rotateY(d*.13+i*.04-.06).translate(d*1.17,0,side/2+1.49).rotateY(i*Math.PI/2);
    parts.push(g);
  }
  const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide});
  mat.addEventListener('dispose',()=>map.dispose());
  const mesh=new T.Mesh(mergeGeometries(parts)!,mat);
  for(const g of parts)g.dispose();
  mesh.name='lago-pergamene';
  mesh.userData.fixedLake=true;
  return mesh;
}
