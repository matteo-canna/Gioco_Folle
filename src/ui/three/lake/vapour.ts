import * as T from 'three';
import {railRadius,railSpeed} from './railway';
import {wheel} from './mechanisms';
import {isles} from './horizon';

// Un'unica serie di particelle per vapore, schiuma e nebbia, anche
// con la camera in movimento. Ogni quad rimane rivolto all'osservatore.
export function vapour(seconds:{value:number},dark:{value:number}){
  const pos:number[]=[],uv:number[]=[],seeds:number[]=[],idx:number[]=[];
  function cloud(x:number,y:number,z:number,kind:number,count:number,phase=0){
    for(let i=0;i<count;i++){
      const n=pos.length/3;
      for(const u of [-1,1])for(const v of [-1,1]){
        pos.push(x,y,z);
        uv.push(u,v);
        seeds.push(kind,i/count,phase);
      }
      idx.push(n,n+2,n+1,n+1,n+2,n+3);
    }
  }
  cloud(.8,1.36,2.52,0,20);
  cloud(0,1.33,0,1,13);
  cloud(wheel.x,.12,wheel.z,2,12);
  for(const {x,y,z,phase} of isles){
    if(phase%3===0)continue;
    const r=Math.hypot(x,z);
    cloud(x*(1-2/r),y-3.1,z*(1-2/r),3,6,phase);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,3));
  geo.setIndex(idx);
  const mat=new T.ShaderMaterial({
    uniforms:{seconds,dark},transparent:true,depthWrite:false,
    vertexShader:`
    uniform float seconds,dark;
    attribute vec3 seed;
    varying vec2 offset;
    varying vec4 mist;
    void main(){
      vec3 p=position;
      float u=seed.y,phase=seed.z;
      float t=fract(seconds*(seed.x<.5?.51:seed.x<1.5?.94:seed.x<2.5?1.83:.36)+u);
      float spin=seconds*1.1+u*137.;
      float r;
      vec3 tint;
      float alpha;
      if(seed.x<.5){
        p+=vec3(-.42*t+.105*t*sin(spin),1.16*t,.16*t*cos(spin));
        r=.101+.34*t;
        tint=mix(vec3(.94,.27,.078),vec3(.17,.145,.145),smoothstep(.0,.28,t));
        alpha=.74*(1.-t);
      }else if(seed.x<1.5){
        float a=seconds*${railSpeed}+.034-.36*t;
        p+=vec3(${railRadius}*sin(a),.58*t,${railRadius}*cos(a));
        r=.069+.165*t;
        tint=vec3(.86,.85,.82);
        alpha=.64*(1.-t);
      }else if(seed.x<2.5){
        p+=vec3(.17*sin(81.*u)-.27*t,.67*t*(1.-t),.13*cos(133.*u)+.18*t);
        r=.046+.03*t;
        tint=vec3(.73,.96,1.);
        alpha=1.-t*t;
      }else{
        p.y+=.21*sin(seconds*.54+phase*2.4)-1.9*t;
        p.xz+=.52*t*vec2(sin(spin),cos(spin));
        r=.54+.62*t;
        tint=vec3(.57,.74,.85);
        alpha=.32*sin(t*3.14159);
      }
      offset=uv;
      mist=vec4(tint*(1.-.7*dark),alpha);
      vec4 view=modelViewMatrix*vec4(p,1.);
      view.xy+=r*uv;
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader:`
    varying vec2 offset;
    varying vec4 mist;
    void main(){
      float f=max(0.,1.-dot(offset,offset));
      gl_FragColor=vec4(mist.rgb,mist.a*f*f);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-vapore';
  mesh.frustumCulled=false;
  return mesh;
}
