import * as T from 'three';

// Il profilo Ultra conserva il risultato della proiezione solare delle sole
// superfici immobili. Le pedine, i dadi e le costruzioni restano nel pass dinamico.
export class LakeShadows {
  private baked=new T.Scene();
  private sources:T.Mesh[]=[];
  private position=new T.Vector3(Infinity);
  private depth=new T.MeshDepthMaterial({side:T.BackSide,colorWrite:false});
  private target?:T.WebGLRenderTarget;
  private source={value:null as T.DepthTexture|null};
  private stamp=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
    side:T.DoubleSide,colorWrite:false,depthWrite:false,depthTest:false
  }));
  private copy=new T.MeshDepthMaterial();

  constructor(private city:T.Group,scene:T.Scene){
    for(const obj of city.children){
      if(!(obj instanceof T.Mesh)||!obj.castShadow||obj instanceof T.InstancedMesh||obj instanceof T.SkinnedMesh)continue;
      if(obj.matrixAutoUpdate && obj.name!=='diorama-terreno')continue;
      const m=obj.material;
      if(!(m instanceof T.MeshStandardMaterial)||m.transparent||m.alphaTest||m.displacementMap||
         m.side!==T.FrontSide||m.shadowSide!==null||obj.customDepthMaterial)continue;
      this.addProxy(obj);
    }
    this.copy.onBeforeCompile=shader=>{
      shader.uniforms.bakedDepth=this.source;
      shader.vertexShader='void main(){gl_Position=vec4(position.xy,0.,1.);}';
      shader.fragmentShader=`
        #include <packing>
        uniform highp sampler2D bakedDepth;
        void main(){
          float z=texelFetch(bakedDepth,ivec2(gl_FragCoord.xy),0).r;
          if(z>=1.)discard;
          gl_FragDepth=z;
          gl_FragColor=packDepthToRGBA(z);
        }`;
    };
    this.stamp.customDepthMaterial=this.copy;
    this.stamp.frustumCulled=false;
    this.stamp.castShadow=true;
    this.stamp.visible=false;
    this.stamp.renderOrder=100;
    scene.add(this.stamp);
  }

  private addProxy(obj:T.Mesh){
    const proxy=new T.Mesh(obj.geometry,this.depth);
    proxy.matrixAutoUpdate=false;
    this.baked.add(proxy);
    this.sources.push(obj);
  }

  // I modelli locali arrivano dopo la costruzione della prima scena.
  addLandmarks(meshes:T.Mesh[]){
    this.active(false);
    this.position.setScalar(Infinity);
    for(const mesh of meshes)this.addProxy(mesh);
  }

  private active(enable:boolean){
    if(this.stamp.visible===enable)return;
    for(const obj of this.sources)obj.castShadow=!enable;
    this.stamp.visible=enable;
  }

  update(renderer:T.WebGLRenderer,sun:T.DirectionalLight,stable:boolean){
    if(!stable || !sun.castShadow || !this.sources.length){
      this.active(false);
      this.position.setScalar(Infinity);
      if(!sun.castShadow)this.release();
      return;
    }
    const size=sun.shadow.mapSize.x;
    if(this.target && this.target.width!==size)this.release();
    if(this.target && this.position.equals(sun.position)){this.active(true);return;}
    this.target??=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size),minFilter:T.NearestFilter});
    this.source.value=this.target.depthTexture;
    this.city.updateWorldMatrix(true,true);
    sun.updateWorldMatrix(true,false);
    sun.target.updateWorldMatrix(true,false);
    sun.shadow.updateMatrices(sun);
    for(let i=0;i<this.sources.length;i++){
      const obj=this.sources[i],proxy=this.baked.children[i] as T.Mesh;
      proxy.geometry=obj.geometry;
      proxy.matrix.copy(obj.matrixWorld);
      proxy.matrixWorldNeedsUpdate=true;
    }
    const previous=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(this.target);
      renderer.render(this.baked,sun.shadow.camera);
      this.position.copy(sun.position);
      this.active(true);
    }finally{
      renderer.setRenderTarget(previous);
      renderer.shadowMap.needsUpdate=true;
    }
  }

  private release(){
    this.target?.dispose();this.target=undefined;this.source.value=null;
  }
  dispose(){
    this.active(false);this.release();
    this.stamp.removeFromParent();this.stamp.geometry.dispose();
    this.stamp.material.dispose();this.copy.dispose();this.depth.dispose();
  }
}
