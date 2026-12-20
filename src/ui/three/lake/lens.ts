import * as T from 'three';

// Il profilo alto legge il colore e la profondità dello stesso fotogramma.
// I riflessi si interrompono al margine dell'immagine, senza un secondo render della città.
export class LakeLens {
  private target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:2});
  private size=new T.Vector2();
  private scene=new T.Scene();
  private ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  private uniforms={
    image:{value:this.target.texture}, depthMap:{value:this.target.depthTexture},
    pixel:{value:new T.Vector2()}, clock:{value:0}, night:{value:0}, focus:{value:0},
    inverseVP:{value:new T.Matrix4()}, vp:{value:new T.Matrix4()}, eye:{value:new T.Vector3()},
  };
  private quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:this.uniforms, depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 coord;
    void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 coord;
    uniform sampler2D image,depthMap;
    uniform mat4 inverseVP,vp;
    uniform vec3 eye;
    uniform vec2 pixel;
    uniform float clock,night,focus;
    float eyeDistance(vec2 uv){
      vec4 view=inverseVP*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
      vec3 delta=view.xyz-eye*view.w;
      return length(delta)/abs(view.w);
    }
    vec3 world(vec2 uv){
      vec4 p=inverseVP*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
      return p.xyz/p.w;
    }
    void main(){
      vec3 p=world(coord);
      float distanceToEye=length(eye-p);
      vec3 c=texture2D(image,coord).rgb;
      float blur=focus>0.?smoothstep(1.3,6.,abs(distanceToEye-focus)):0.;
      if(focus>0.)blur=max(blur,.57*smoothstep(.22,.51,abs(coord.y-.47)));
      float occ=0.;
      vec3 soft=vec3(0.), glow=vec3(0.);
      for(int i=0;i<4;i++){
        float a=float(i)*1.570796;
        vec2 dir=vec2(cos(a),sin(a));
        vec2 nearUV=coord+pixel*dir*3.;
        float dz=distanceToEye-eyeDistance(nearUV);
        occ+=smoothstep(.025,.11,dz)*(1.-smoothstep(.14,.48,dz));
        vec3 tap=texture2D(image,coord+pixel*dir*(1.1+blur*4.)).rgb;
        soft+=tap;
        glow+=max(tap-vec3(.78),0.);
      }
      c=mix(c,soft*.25,.045+blur*.72)*(1.-.035*occ);
      c+=glow*(.026+.07*night);
      // Attraversamento del raggio riflesso sul piano del lago.
      if(max(abs(p.x),abs(p.z))<4.5 && abs(p.y-.09)<.011 && c.b>c.r){
        vec3 r=reflect(normalize(p-eye),normalize(vec3(.026*sin(p.z*37.+clock),1.,.017*cos(p.x*48.-clock))));
        for(int i=1;i<=8;i++){
          vec3 q=p+r*(.036*float(i*i));
          vec4 clip=vp*vec4(q,1.);
          vec2 uv=clip.xy/clip.w*.5+.5;
          if(clip.w<=0.||min(uv.x,uv.y)<.005||max(uv.x,uv.y)>.995)break;
          vec3 hit=world(uv);
          if(hit.y>.11 && dot(hit-eye,hit-eye)<dot(q-eye,q-eye) && dot(hit-q,hit-q)<.2304){
            c=mix(c,texture2D(image,uv).rgb,.39*(1.-smoothstep(7.,13.,float(i))));
            break;
          }
        }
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
      c=mix(c,mix(vec3(.82,.83,.94),vec3(.11,.15,.32),night),horizon*.22);
      if(max(abs(p.x),abs(p.z))<4.4 && abs(p.y-.09)<.013 && c.b>c.r){
        c+=twilight*vec3(.23,.092,.032)*smoothstep(.2,1.,sin(p.z*58.+clock+p.x*4.));
        c=mix(c,vec3(.68,.42,.49),.12*twilight);
      }
      c*=vec3(1.04,1.012,.975)*(1.-.12*dot(coord-.5,coord-.5));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  constructor(readonly ultra=false){
    this.target.samples=ultra?2:0;
    this.scene.add(this.quad);
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,time:number,night:number,focus:number){
    renderer.getDrawingBufferSize(this.size);
    const {x,y}=this.size;
    if(!x||!y)return;
    const scale=Math.min(1,(this.ultra?3200:2000)/Math.max(x,y));
    this.target.setSize(Math.round(x*scale),Math.round(y*scale));
    const u=this.uniforms;
    u.pixel.value.set(1/this.target.width,1/this.target.height);
    u.clock.value=time; u.night.value=night; u.focus.value=focus;
    u.eye.value.copy(camera.position);
    renderer.setRenderTarget(this.target);
    try {renderer.render(scene,camera);} finally {renderer.setRenderTarget(null);}
    u.vp.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    u.inverseVP.value.copy(u.vp.value).invert();
    // Il conteggio della scena deve includere anche il passaggio finale.
    const reset=renderer.info.autoReset;
    renderer.info.autoReset=false;
    try {renderer.render(this.scene,this.ortho);} finally {renderer.info.autoReset=reset;}
  }
  dispose(){this.target.dispose();this.quad.geometry.dispose();this.quad.material.dispose();}
}
