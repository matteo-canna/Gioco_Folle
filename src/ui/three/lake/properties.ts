import * as T from 'three';

type Part={mesh:T.InstancedMesh,local:T.Matrix4};

// I gruppi rimangono riferimenti per la regia e le animazioni a strati.
// Ogni sagoma viene costruita una volta e ridisegnata per istanze.
export class LakeProperties {
  private models=new Map<string,Part[]>();
  private batches=new Map<string,T.InstancedMesh>();
  private instances=new WeakMap<T.Object3D,Part[]>();
  private matrix=new T.Matrix4();
  dirty=false;
  constructor(private scene:T.Scene,private plots:T.Group[]){}

  create(shape:string,variant:string,build:()=>T.Group){
    const key=shape+'|'+variant;
    let parts=this.models.get(key);
    if(!parts){
      const source=build();
      // Lascia al renderer originale i modelli con articolazioni o trasparenze.
      const meshes=source.children.filter((o):o is T.Mesh<T.BufferGeometry,T.Material>=>
        o instanceof T.Mesh && !Array.isArray(o.material) && !o.material.transparent && !o.children.length);
      if(meshes.length!==source.children.length)return source;
      parts=meshes.map((o,i)=>{
        // Il supporto in ottone è identico su tutte le bandiere. Le stoffe
        // mantengono la loro texture, le finestre il materiale del ciclo solare.
        const brass=shape==='flag' && o.material instanceof T.MeshStandardMaterial && !o.material.map;
        const id=shape+'/'+i+'/'+(brass?'pole':o.material.uuid);
        let mesh=this.batches.get(id);
        if(!mesh){
          mesh=new T.InstancedMesh(o.geometry,o.material,this.plots.length);
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
          mesh.castShadow=o.castShadow;
          mesh.receiveShadow=o.receiveShadow;
          mesh.count=0;
          mesh.visible=false;
          this.batches.set(id,mesh);
          this.scene.add(mesh);
        }else if(mesh.geometry!==o.geometry)o.geometry.dispose();
        o.updateMatrix();
        return {mesh,local:o.matrix};
      });
      this.models.set(key,parts);
    }
    const group=new T.Group();
    // L'animazione di costruzione ordina i livelli per altezza.
    if(shape!=='flag')for(const p of parts){
      const layer=new T.Object3D();
      layer.position.setFromMatrixPosition(p.local);
      layer.matrixAutoUpdate=false;
      group.add(layer);
    }
    this.instances.set(group,parts);
    this.dirty=true;
    return group;
  }

  sync(){
    if(!this.dirty)return;
    this.dirty=false;
    for(const mesh of this.batches.values())mesh.count=0;
    for(const plot of this.plots){
      for(const obj of plot.children){
        const model=this.instances.get(obj);
        if(!model || !obj.visible)continue;
        obj.updateWorldMatrix(true,false);
        for(let i=0;i<model.length;i++){
          if(obj.children[i]?.visible===false)continue;
          const {mesh,local}=model[i];
          mesh.setMatrixAt(mesh.count++,this.matrix.multiplyMatrices(obj.matrixWorld,local));
        }
      }
    }
    for(const mesh of this.batches.values()){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  }

  dispose(){
    for(const mesh of this.batches.values()){
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
    }
    this.batches.clear();
    this.models.clear();
  }
}
