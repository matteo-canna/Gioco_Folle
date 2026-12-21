import * as T from 'three';

// Il livello 27 esiste solo durante la cattura. Non altera raycast o ombre.
export class StillLayer {
  private target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)});
  private stamp=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{plate:{value:this.target.texture},zmap:{value:this.target.depthTexture}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D plate,zmap;
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy);
      float z=texelFetch(zmap,p,0).r;
      if(z>=1.)discard;
      gl_FragDepth=z;
      gl_FragColor=texelFetch(plate,p,0);
    }`
  }));
  private matrix=new T.Matrix4();
  private vp=new T.Matrix4();
  private valid=false;
  private stable=0;
  private width=0;
  private height=0;
  private fog=new T.Color();
  private density=0;
  private environment=0;
  private intensity:number[]=[];
  private objects:T.Object3D[]=[];
  private lights:T.Light[]=[];
  constructor(){
    this.stamp.frustumCulled=false;
    this.stamp.renderOrder=-9999;
  }
  render(r:T.WebGLRenderer,s:T.Scene,c:T.PerspectiveCamera,out:T.WebGLRenderTarget){
    if(!this.objects.length)s.traverse(o=>{
      if(o instanceof T.Light)this.lights.push(o);
      if(o.userData.fixedLake)this.objects.push(o);
    });
    this.vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    const density=s.fog instanceof T.FogExp2?s.fog.density:0;
    let changed=this.width!==out.width||this.height!==out.height||
      this.environment!==s.environmentIntensity || this.density!==density ||
      (!!s.fog && !this.fog.equals(s.fog.color));
    for(let i=0;i<16&&!changed;i++)
      changed=Math.abs(this.vp.elements[i]-this.matrix.elements[i])>1e-6;
    for(let i=0;i<this.lights.length;i++){
      const n=this.lights[i].intensity;
      if(this.intensity[i]!==n){this.intensity[i]=n;changed=true;}
    }
    if(changed){
      this.width=out.width;this.height=out.height;
      if(s.fog)this.fog.copy(s.fog.color);
      this.density=density;this.environment=s.environmentIntensity;
      this.stable=0;this.valid=false;this.matrix.copy(this.vp);
    }
    if(++this.stable<5||r.shadowMap.needsUpdate||out.samples){
      this.valid=false;
      r.render(s,c);return;
    }
    const mask=c.layers.mask,auto=s.matrixWorldAutoUpdate;
    try{
      for(const o of this.objects)o.layers.set(27);
      if(!this.valid){
        this.target.setSize(out.width,out.height);
        for(const l of this.lights)l.layers.enable(27);
        c.layers.set(27);
        r.setRenderTarget(this.target);
        r.render(s,c);
        this.valid=true;
        // La cattura ha già aggiornato le trasformazioni di tutta la scena.
        s.matrixWorldAutoUpdate=false;
      }
      c.layers.mask=mask;
      r.setRenderTarget(out);
      s.add(this.stamp);
      r.render(s,c);
    }finally{
      s.matrixWorldAutoUpdate=auto;
      this.stamp.removeFromParent();
      c.layers.mask=mask;
      for(const o of this.objects)o.layers.set(0);
      for(const l of this.lights)l.layers.disable(27);
    }
  }
  dispose(){this.target.dispose();this.stamp.geometry.dispose();this.stamp.material.dispose();}
}
