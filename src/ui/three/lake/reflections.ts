import {lakePrefs} from '../../lakePrefs';
import * as T from 'three';

// Il bersaglio contiene solo il rettangolo del lago, con un campione per
// pixel Retina. Durante i movimenti di camera la lente usa direttamente il raggio.
export const trace=`
vec4 reflectionAt(vec3 p){
  vec3 r=reflect(normalize(p-eye),normalize(vec3(.026*sin(p.z*37.+clock),1.,.017*cos(p.x*48.-clock))));
  // Proiezione affine del raggio in coordinate omogenee.
  vec4 origin=vp*vec4(p,1.);
  vec4 stepClip=vp*vec4(r,0.);
  for(int i=1;i<=8;i++){
    vec3 q=p+r*(.036*float(i*i));
    vec4 clip=origin+stepClip*(.036*float(i*i));
    vec2 uv=clip.xy/clip.w*.5+.5;
    if(clip.w<=0.||min(uv.x,uv.y)<.005||max(uv.x,uv.y)>.995)break;
    vec3 hit=world(uv);
    if(hit.y>.11 && dot(hit-eye,hit-eye)<dot(q-eye,q-eye) && dot(hit-q,hit-q)<.2304){
      float a=.39*(1.-smoothstep(7.,13.,float(i)));
      return vec4(texture2D(image,uv).rgb*a,a);
    }
  }
  return vec4(0.);
}`;

const buffer=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false});
export class Reflections{
  private first=buffer();
  private second=buffer();
  private last=-1;
  private since=-1;
  private matrix=new T.Matrix4();
  private point=new T.Vector4();
  private area=new T.Vector4();
  private scene=new T.Scene();
  private quad:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>;
  private w=0;
  private h=0;
  readonly uniforms={
    area:{value:this.area},oldLight:{value:this.first.texture},newLight:{value:this.second.texture},
    fade:{value:-1}
  };
  constructor(shared:Record<string,T.IUniform>){
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      depthWrite:false,depthTest:false,
      uniforms:{...shared,area:this.uniforms.area},
      vertexShader:`varying vec2 coord;
        uniform vec4 area;
        void main(){coord=area.xy+uv*area.zw;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 coord;
        uniform sampler2D image,depthMap;
        uniform mat4 inverseVP,vp;
        uniform vec3 eye;
        uniform float clock;
        vec3 world(vec2 uv){
          vec4 p=inverseVP*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
          return p.xyz/p.w;
        }
        ${trace}
        void main(){
          vec3 p=world(coord);
          gl_FragColor=(max(abs(p.x),abs(p.z))<4.5 && abs(p.y-.09)<.011)?reflectionAt(p):vec4(0.);
        }`
    }));
    this.scene.add(this.quad);
  }
  private crop(w:number,h:number){
    let x0=w,y0=h,x1=0,y1=0;
    for(let i=0;i<8;i++){
      const p=this.point.set(i&1?4.5:-4.5,i&2?.102:.078,i&4?4.5:-4.5,1).applyMatrix4(this.matrix);
      if(p.w<=0)return false;
      const x=w*(.5+.5*p.x/p.w),y=h*(.5+.5*p.y/p.w);
      x0=Math.min(x0,Math.floor(x));x1=Math.max(x1,Math.ceil(x));
      y0=Math.min(y0,Math.floor(y));y1=Math.max(y1,Math.ceil(y));
    }
    x0=Math.max(0,x0);x1=Math.min(w,x1);y0=Math.max(0,y0);y1=Math.min(h,y1);
    const width=x1-x0,height=y1-y0;
    if(width<=0||height<=0||width*height>w*h*.5)return false;
    this.area.set(x0/w,y0/h,width/w,height/h);
    this.first.setSize(width,height);this.second.setSize(width,height);
    return true;
  }
  update(renderer:T.WebGLRenderer,camera:T.Camera,vp:T.Matrix4,w:number,h:number,time:number){
    const u=this.uniforms;
    u.fade.value=-1;
    let moved=this.w!==w||this.h!==h||this.since<0;
    for(let i=0;i<16&&!moved;i++)moved=Math.abs(this.matrix.elements[i]-vp.elements[i])>1e-5;
    if(moved){
      this.matrix.copy(vp);this.w=w;this.h=h;this.since=time;this.last=-1;
      return;
    }
    if(time-this.since<.18)return;
    const init=this.last<0;
    if(init&&!this.crop(w,h)){this.since=time;return;}
    if(init || time-this.last>=100/(30*lakePrefs.water)){
      const temp=this.first;this.first=this.second;this.second=temp;
      const previous=renderer.getRenderTarget();
      try{
        renderer.setRenderTarget(this.second);
        renderer.render(this.scene,camera);
      }finally{renderer.setRenderTarget(previous);}
      u.newLight.value=this.second.texture;
      u.oldLight.value=init?this.second.texture:this.first.texture;
      this.last=time;
    }
    u.fade.value=Math.min(1,(time-this.last)*30*lakePrefs.water/100);
  }
  dispose(){
    this.first.dispose();this.second.dispose();this.quad.geometry.dispose();this.quad.material.dispose();
  }
}
