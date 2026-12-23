import {StillLayer} from './still';
import {Reflections,trace} from './reflections';
import * as T from 'three';

// Il profilo alto legge il colore e la profondità dello stesso fotogramma.
// I riflessi si interrompono al margine dell'immagine, senza un secondo render della città.
export class LakeLens {
  private target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:2});
  private cache?:StillLayer;
  private size=new T.Vector2();
  private scene=new T.Scene();
  private ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  private uniforms={
    image:{value:this.target.texture}, depthMap:{value:this.target.depthTexture},
    projection:{value:new T.Vector4()}, offset:{value:new T.Vector2()},
    pixel:{value:new T.Vector2()}, clock:{value:0}, night:{value:0}, focus:{value:0},
    inverseVP:{value:new T.Matrix4()}, vp:{value:new T.Matrix4()}, eye:{value:new T.Vector3()},
  };
  private reflections?:Reflections;
  private quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:this.uniforms, depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 coord; varying vec4 baseWorld;
    uniform mat4 inverseVP;
    void main(){
      coord=uv;
      baseWorld=inverseVP*vec4(position.xy,0.,1.);
      gl_Position=vec4(position.xy,0.,1.);
    }`,
    fragmentShader:`varying vec2 coord; varying vec4 baseWorld;
    uniform sampler2D image,depthMap;
    #ifdef LAKE_REFLECTIONS
      uniform sampler2D oldLight,newLight;
      uniform float fade;
      uniform vec4 area;
    #endif
    uniform mat4 inverseVP,vp;
    uniform vec3 eye;
    uniform vec2 pixel,offset;
    uniform vec4 projection;
    uniform float clock,night,focus;
    float eyeDistance(vec2 uv){
      // Prospettiva inversa in spazio camera, senza trasformare ogni vicino nel mondo.
      float z=texture2D(depthMap,uv).r*2.-1.;
      vec2 ray=(uv*2.-1.)*projection.xy+offset;
      return sqrt(1.+dot(ray,ray))/abs(z*projection.z+projection.w);
    }
    vec3 world(vec2 uv){
      vec4 p=inverseVP*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
      return p.xyz/p.w;
    }
    ${trace}
    void main(){
      // Il fondale senza profondità non richiede occlusione, riflessi o sfocatura.
      float centerDepth=texture2D(depthMap,coord).r;
      if(centerDepth>=1.){
        gl_FragColor=texture2D(image,coord);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return;
      }
      // Interpolazione omogenea prima della divisione prospettica.
      vec4 homogeneous=baseWorld+inverseVP[2]*(2.*centerDepth-1.);
      vec3 p=homogeneous.xyz/homogeneous.w;
      float distanceToEye=length(eye-p);
      vec3 c=texture2D(image,coord).rgb;
      float blur=focus>0.?smoothstep(1.3,6.,abs(distanceToEye-focus)):0.;
      if(focus>0.)blur=max(blur,.57*smoothstep(.22,.51,abs(coord.y-.47)));
      float radius=max(abs(p.x),abs(p.z));
      float backdrop=smoothstep(6.6,10.5,radius)*smoothstep(11.,17.,length(eye));
      blur=max(blur,.48*backdrop);
      float occ=0.;
      blur=max(blur,.36*smoothstep(.32,.5,abs(coord.y-.51))*smoothstep(12.,20.,distanceToEye));
      vec3 soft=vec3(0.), glow=vec3(0.);
      for(int i=0;i<4;i++){
        vec2 dir=i==0?vec2(1,0):i==1?vec2(0,1):i==2?vec2(-1,0):vec2(0,-1);
        vec2 nearUV=coord+pixel*dir*3.;
        float dz=distanceToEye-eyeDistance(nearUV);
        occ+=smoothstep(.025,.11,dz)*(1.-smoothstep(.14,.48,dz));
        vec3 tap=texture2D(image,coord+pixel*dir*(1.1+blur*4.)).rgb;
        soft+=tap;
        glow+=max(tap-vec3(.78),0.);
      }
      // Antialias sui contorni ad alto contrasto a densità Retina.
      float edge=length(c-soft*.25);
      c=mix(c,soft*.25,.045+blur*.72+.16*smoothstep(.12,.6,edge)*(1.-blur))*(1.-.062*occ);
      c+=glow*(.026+.07*night);
      // Attraversamento del raggio riflesso sul piano del lago.
      if(radius<4.5 && abs(p.y-.09)<.011 && c.b>c.r){
        vec4 reflection;
        #ifdef LAKE_REFLECTIONS
          if(fade>=0.){
            vec2 uv=(coord-area.xy)/area.zw;
            reflection=mix(texture2D(oldLight,uv),texture2D(newLight,uv),fade);
          }else
        #endif
        reflection=reflectionAt(p);
        c=c*(1.-reflection.a)+reflection.rgb;
      }
      // Diffusion radiale desaturata nelle zone di luce.
      vec2 toSun=vec2(.73,.88)-coord;
      vec3 shafts=vec3(0.);
      if(night<1.)for(int j=1;j<=4;j++){
        vec3 sampleLight=texture2D(image,coord+toSun*.021*float(j)).rgb;
        shafts+=max(sampleLight-.74,0.);
      }
      c+=shafts*.027*(1.-night);
      float twilight=4.*night*(1.-night);
      c+=shafts*vec3(.055,.027,.008)*twilight;
      float horizon=smoothstep(8.,18.,length(p.xz))*(1.-smoothstep(3.,7.,p.y));
      c=mix(c,mix(vec3(.82,.83,.94),vec3(.11,.15,.32),night),horizon*mix(.13,.31,smoothstep(.1,.4,night)));
      if(radius<4.4 && abs(p.y-.09)<.013 && c.b>c.r){
        c+=twilight*vec3(.23,.092,.032)*smoothstep(.2,1.,sin(p.z*58.+clock+p.x*4.));
        c=mix(c,vec3(.68,.42,.49),.12*twilight);
      }
      c*=mix(vec3(.992,.996,.966),mix(vec3(.95,.97,1.),vec3(.73,.755,.82),smoothstep(.05,.4,night)),backdrop);
      c*=mix(vec3(1.075,1.008,.935),vec3(.92,.98,1.09),night)*(1.-.12*dot(coord-.5,coord-.5));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  constructor(readonly ultra=false){
    this.target.samples=ultra?2:0;
    if(ultra){
      this.reflections=new Reflections(this.uniforms);
      Object.assign(this.uniforms,this.reflections.uniforms);
      this.quad.material.defines.LAKE_REFLECTIONS=1;
    }
    this.scene.add(this.quad);
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,time:number,night:number,focus:number){
    renderer.getDrawingBufferSize(this.size);
    const {x,y}=this.size;
    if(!x||!y)return;
    const scale=this.ultra?1:Math.min(1,2000/Math.max(x,y));
    const samples=this.ultra && renderer.getPixelRatio()<1.8?2:0;
    if(this.target.samples!==samples){this.target.dispose();this.target.samples=samples;}
    this.target.setSize(Math.round(x*scale),Math.round(y*scale));
    const u=this.uniforms;
    u.pixel.value.set(1/this.target.width,1/this.target.height);
    u.clock.value=time; u.night.value=night; u.focus.value=focus;
    const m=camera.projectionMatrixInverse.elements;
    u.projection.value.set(m[0],m[5],m[11],m[15]);
    u.offset.value.set(m[12],m[13]);
    u.eye.value.copy(camera.position);
    renderer.setRenderTarget(this.target);
    try {
      if(this.ultra)(this.cache??=new StillLayer()).render(renderer,scene,camera,this.target);
      else renderer.render(scene,camera);
    } finally {renderer.setRenderTarget(null);}
    u.vp.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.inverseVP.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    // Il conteggio della scena deve includere anche il passaggio finale.
    const reset=renderer.info.autoReset;
    renderer.info.autoReset=false;
    try {
      this.reflections?.update(renderer,this.ortho,u.vp.value,this.target.width,this.target.height,time);
      renderer.render(this.scene,this.ortho);
    } finally {renderer.info.autoReset=reset;}
  }
  dispose(){this.cache?.dispose();this.reflections?.dispose();this.target.dispose();this.quad.geometry.dispose();this.quad.material.dispose();}
}
