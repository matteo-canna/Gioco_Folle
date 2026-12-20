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
  private key='';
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
    const key=[out.width,out.height,s.fog?.color.getHex(),s.environmentIntensity,
      ...this.lights.map(l=>l.intensity.toFixed(4))].join('/');
    this.vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    if(key!==this.key||this.vp.elements.some((x,i)=>Math.abs(x-this.matrix.elements[i])>1e-6)){
      this.stable=0;this.valid=false;this.key=key;this.matrix.copy(this.vp);
    }
    if(++this.stable<5||r.shadowMap.needsUpdate||out.samples){
      this.valid=false;
      r.render(s,c);return;
    }
    const mask=c.layers.mask;
    try{
      for(const o of this.objects)o.layers.set(27);
      if(!this.valid){
        this.target.setSize(out.width,out.height);
        for(const l of this.lights)l.layers.enable(27);
        c.layers.set(27);
        r.setRenderTarget(this.target);
        r.render(s,c);
        this.valid=true;
      }
      c.layers.mask=mask;
      r.setRenderTarget(out);
      s.add(this.stamp);
      r.render(s,c);
    }finally{
      this.stamp.removeFromParent();
      c.layers.mask=mask;
      for(const o of this.objects)o.layers.set(0);
      for(const l of this.lights)l.layers.disable(27);
    }
  }
  dispose(){this.target.dispose();this.stamp.geometry.dispose();this.stamp.material.dispose();}
}
