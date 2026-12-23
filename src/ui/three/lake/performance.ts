// Campioni in secondi. Ignora la riattivazione della finestra e usa isteresi
// per evitare di riallocare i buffer a ogni picco isolato.
export class LakeBudget {
  level=0;
  private frames=0;
  private seconds=0;
  private fast=0;
  private stalls=0;
  sample(dt:number,ultra=false){
    // Ultra è una scelta esplicita: neanche i blocchi di compilazione
    // iniziali devono ridurre dettagli, ombre o risoluzione della partita.
    if(ultra)return false;
    if(dt>.18){
      if(++this.stalls===3 && this.level<3){
        this.frames=this.seconds=this.fast=0;
        this.level=3;
        return true;
      }
    }else this.stalls=0;
    if(dt<=0 || dt>.75)return false;
    this.seconds+=dt;
    if(++this.frames<8 || this.seconds<.85)return false;
    const fps=this.frames/this.seconds;
    this.frames=this.seconds=0;
    this.fast=fps>54?this.fast+1:0;
    const before=this.level;
    if(fps<36)this.level=Math.min(3,this.level+(fps<18?2:1));
    else if(this.fast>=6 && this.level){this.level--;this.fast=0;}
    return before!==this.level;
  }
  ratio(width:number,height:number,dpr:number,ultra:boolean){
    if(ultra)return dpr;
    const limit=2050000*[1,.74,.5,.31][this.level];
    const ratio=Math.min(dpr*[1,.88,.74,.53][this.level],Math.sqrt(limit/Math.max(1,width*height)));
    // Sotto 560 righe i nomi e i prezzi sulle caselle non si leggono più: oltre non si scende.
    return Math.max(ratio,Math.min(dpr,560/Math.max(1,height)));
  }
}

import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// In emergenza mantieni texture, colori delle caselle e luce diurna,
// sostituendo solo superfici statiche e geometrie di dettaglio.
export class LakeDetail {
  private originals=new Map<T.Mesh,[T.Material,T.BufferGeometry]>();
  private tiles=new Map<T.Mesh,T.BufferGeometry>();
  private lightTile?:T.BufferGeometry;
  set(low:boolean,city:T.Group,tiles:T.Mesh[]){
    if(!low){this.restore();return;}
    if(this.tiles.size)return;
    const geo=this.lightTile=new RoundedBoxGeometry(.96,.142,.96,1,.05);
    const count=geo.attributes.position.count;
    geo.clearGroups();
    geo.addGroup(0,count/3,0);
    geo.addGroup(count/3,count/6,1);
    geo.addGroup(count/2,count/2,0);
    for(const tile of tiles){
      this.tiles.set(tile,tile.geometry);
      tile.geometry=geo;
      const top=(tile.material as T.MeshStandardMaterial[])[1];
      top.bumpMap=null;
      top.needsUpdate=true;
    }
    for(const obj of city.children){
      if(!(obj instanceof T.Mesh)||obj instanceof T.InstancedMesh||!(obj.material instanceof T.MeshStandardMaterial))continue;
      const mat=obj.material;
      const water=obj.name==='lake-water';
      if((mat.transparent && !water) || mat.vertexColors)continue;
      this.originals.set(obj,[mat,obj.geometry]);
      if((water || obj.name==='diorama-terreno') && obj.geometry instanceof T.PlaneGeometry){
        const source=obj.geometry;
        const {width,height,widthSegments,heightSegments}=source.parameters;
        const n=water?8:64;
        const simplified=new T.PlaneGeometry(width,height,n,n).rotateX(-Math.PI/2);
        for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
          const index=Math.round(y*heightSegments/n)*(widthSegments+1)+Math.round(x*widthSegments/n);
          simplified.attributes.position.setY(y*(n+1)+x,source.attributes.position.getY(index));
        }
        simplified.computeVertexNormals();
        obj.geometry=simplified;
      }
      const simple=new T.MeshLambertMaterial({map:mat.map,color:mat.color,side:mat.side,emissiveMap:mat.emissiveMap,emissive:mat.emissive});
      simple.color=mat.color;
      simple.transparent=mat.transparent;
      simple.opacity=mat.opacity;
      simple.alphaMap=mat.alphaMap;
      obj.material=simple;
    }
  }
  restore(){
    for(const [mesh,[material,geometry]] of this.originals){
      (mesh.material as T.Material).dispose();
      mesh.material=material;
      if(mesh.geometry!==geometry)mesh.geometry.dispose();
      mesh.geometry=geometry;
    }
    for(const [tile,geometry] of this.tiles){
      tile.geometry=geometry;
      const top=(tile.material as T.MeshStandardMaterial[])[1];
      top.bumpMap=top.map;
      top.needsUpdate=true;
    }
    this.lightTile?.dispose();
    this.lightTile=undefined;
    this.tiles.clear();
    this.originals.clear();
  }
}

// Lascia le superfici originali al raycaster, anche lungo i bordi curvi.
export class LakeRims {
  private hidden=new T.MeshBasicMaterial({visible:false});
  private source?:T.BufferGeometry;
  readonly mesh:T.InstancedMesh;
  constructor(private tiles:T.Mesh[]){
    this.mesh=new T.InstancedMesh(new T.BufferGeometry(),(tiles[0].material as T.Material[])[0],tiles.length);
    this.mesh.receiveShadow=true;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    for(const tile of tiles)(tile.material as T.Material[])[0]=this.hidden;
    this.sync();
  }
  sync(){
    const geo=this.tiles[0].geometry;
    const init=geo!==this.source;
    if(init){
      this.source=geo;
      const sides=geo.clone();
      sides.clearGroups();
      const indices:number[]=[];
      for(const g of geo.groups)if(g.materialIndex===0)
        for(let i=g.start;i<g.start+g.count;i++)indices.push(i);
      sides.setIndex(indices);
      this.mesh.geometry.dispose();
      this.mesh.geometry=sides;
    }
    const attr=this.mesh.instanceMatrix;
    for(let i=0;i<this.tiles.length;i++){
      const tile=this.tiles[i];
      if(!init && attr.array[i*16+13]===Math.fround(tile.position.y))continue;
      tile.updateMatrix();
      this.mesh.setMatrixAt(i,tile.matrix);
      attr.addUpdateRange(i*16,16);
      attr.needsUpdate=true;
    }
    if(init){
      this.mesh.computeBoundingSphere();
      this.mesh.boundingSphere!.radius+=.05;
    }
  }
  dispose(){
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.hidden.dispose();
  }
}
