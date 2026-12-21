import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Un giro comprende 21 battiti e 10 oscillazioni della coda. La quota
// e la posa si ricongiungono lungo la stessa orbita anche dopo più giri.
const orbitRate=.22;
const beats=21;
const wingRate=orbitRate*beats;

// Una sola mesh per il drago. Il corpo è orientato lungo +Z, le ali si
// piegano prima alla spalla e poi al polso, con la punta in ritardo.
export function makeDrake(seconds:{value:number}){
  const pieces:T.BufferGeometry[]=[];
  const scales=0x293449,crest=0xc08757;
  function paint(g:T.BufferGeometry,hex:number,wing=false){
    const c=new T.Color(hex);
    const n=g.attributes.position.count;
    const rgb=new T.BufferAttribute(new Float32Array(3*n),3);
    for(let i=0;i<n;i++)rgb.setXYZ(i,c.r,c.g,c.b);
    g.deleteAttribute('uv');
    g.setAttribute('color',rgb);
    g.setAttribute('wing',new T.BufferAttribute(new Float32Array(n).fill(+wing),1));
    pieces.push(g);
  }
  const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  function bone(a:T.Vector3,b:T.Vector3,r:number,end:number,color=scales,wing=false){
    const axis=b.clone().sub(a);
    const shape=new T.CylinderGeometry(end,r,axis.length(),7).toNonIndexed();
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize()));
    shape.translate(...a.clone().lerp(b,.5).toArray());
    paint(shape,color,wing);
  }
  function gem(x:number,y:number,z:number,w:number,h:number,d:number,hex:number){
    paint(new T.DodecahedronGeometry().scale(w,h,d).translate(x,y,z),hex);
  }
  gem(0,0,0,.19,.2,.48,scales);
  gem(0,-.08,.06,.153,.15,.365,0x96674e);
  bone(v(0,.01,.25),v(0,.24,.55),.14,.085);
  gem(0,.25,.64,.14,.12,.19,scales);
  gem(0,.22,.79,.095,.07,.124,0x415165);
  for(let i=0;i<10;i++){
    const t=i/10,z=-.29-t*1.25;
    const y=(u:number)=>-.22*Math.sin(u*Math.PI);
    bone(v(0,y(t),z),v(0,y(t+.1),z-.125),.128-.115*t,.128-.115*(t+.1));
    if(i<7)bone(v(0,y(t)+.09*(1-t),z),v(0,y(t)+.24*(1-t),z-.1),.05*(1-t),0,crest);
  }
  for(const s of [-1,1]){
    gem(.103*s,.28,.727,.03,.028,.044,0xffcb53);
    bone(v(.08*s,.305,.61),v(.145*s,.44,.4),.048,0,crest);
    bone(v(.085*s,-.06,-.12),v(.165*s,-.22,-.31),.075,.036);
    bone(v(.165*s,-.22,-.31),v(.138*s,-.29,-.48),.04,.013,crest);
    const shoulder=v(.09*s,.08,.19),elbow=v(.53*s,.19,.07),wrist=v(.91*s,.25,.38);
    const tips=[v(1.63*s,.05,.13),v(1.42*s,.01,-.36),v(1.08*s,0,-.67),
      v(.66*s,-.02,-.76),v(.12*s,0,-.33)];
    const panel=(a:T.Vector3,b:T.Vector3,c:T.Vector3,color:number)=>{
      const geo=new T.BufferGeometry().setFromPoints([a,b,c]);
      geo.computeVertexNormals();paint(geo,color,true);
    };
    panel(shoulder,elbow,tips[4],0x603841);
    panel(elbow,wrist,tips[4],0x753f4f);
    bone(shoulder,elbow,.067,.039,scales,true);
    bone(elbow,wrist,.039,.028,scales,true);
    for(let i=0;i<tips.length;i++){
      bone(wrist,tips[i],.023,.005,scales,true);
      if(!i)continue;
      const mid=tips[i-1].clone().lerp(tips[i],.5).lerp(wrist,.17);
      mid.y-=.07;
      panel(wrist,tips[i-1],mid,0x884953);
      panel(wrist,mid,tips[i],0x673c52);
    }
  }
  const geo=mergeGeometries(pieces)!;
  pieces.forEach(p=>p.dispose());
  const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true,shininess:18});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.flightTime=seconds;
    shader.vertexShader='attribute float wing; uniform float flightTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float beat=flightTime*${wingRate};
      if(wing>.5){
        float span=abs(position.x);
        float angle=(.48+.33*sin(flightTime*${4*orbitRate}))*sin(beat)+.14;
        float tip=angle-.4*cos(beat);
        float arm=max(0.,min(span,.91)-.09);
        float finger=max(0.,span-.91);
        transformed.x+=sign(position.x)*(arm*(cos(angle)-1.)+finger*(cos(tip)-1.));
        transformed.y+=arm*sin(angle)+finger*sin(tip);
      }else if(position.z<-.4){
        transformed.x+=.26*smoothstep(.4,1.52,-position.z)*sin(beat*${10/beats}+position.z*2.);
      }
    `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-drago';
  geo.boundingSphere=new T.Sphere(new T.Vector3(),2.2);
  return mesh;
}

export function flyDrake(mesh:T.Mesh,t:number){
  // Ellisse dietro la città. L'asse lungo segue la diagonale del tabellone.
  const a=t*orbitRate+.28,u=5.6*Math.sin(a),v=-6+2.7*Math.cos(a);
  mesh.position.set((v+u)*Math.SQRT1_2,3.54+.42*Math.sin(2*a)+.08*Math.sin(t*wingRate),(v-u)*Math.SQRT1_2);
  const du=5.6*Math.cos(a),dv=-2.7*Math.sin(a);
  mesh.rotation.set(-.12*Math.cos(2*a),Math.atan2(dv+du,dv-du),.12+.32*Math.sin(a)**4,'YXZ');
}
