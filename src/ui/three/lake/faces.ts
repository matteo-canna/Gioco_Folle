import * as T from 'three';

// Ogni casella occupa uno strato intero: nessuna perdita di risoluzione e
// nessuna contaminazione dei bordi fra caselle negli ingrandimenti e nelle mipmap.
export class LakeFaces {
  private maps:T.DataArrayTexture;
  private source?:T.BufferGeometry;
  private gain:T.InstancedBufferAttribute;
  private axis:T.InstancedBufferAttribute;
  private tops:T.MeshStandardMaterial[];
  readonly mesh:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;

  constructor(private tiles:T.Mesh[],rims:T.InstancedMesh){
    this.tops=tiles.map(t=>(t.material as T.MeshStandardMaterial[])[1]);
    const n=tiles.length;
    const size=512;

    this.gain=new T.InstancedBufferAttribute(new Float32Array(n),1).setUsage(T.DynamicDrawUsage);
    this.axis=new T.InstancedBufferAttribute(new Float32Array(n*2),2);
    for(let i=0;i<n;i++){
      const map=this.tops[i].map!;
      this.axis.setXY(i,Math.cos(map.rotation),Math.sin(map.rotation));
    }
    // I canvas sono già la sorgente senza perdita. Conserva la copia RGBA
    // contigua solo durante il trasferimento (40 MiB per 40 caselle).
    const pack=()=>{
      const data=new Uint8Array(size*size*4*n);
      for(let i=0;i<n;i++){
        const canvas=this.tops[i].map!.image as HTMLCanvasElement;
        data.set(canvas.getContext('2d')!.getImageData(0,0,size,size).data,i*size*size*4);
      }
      return data;
    };
    const maps=this.maps=new T.DataArrayTexture(null,size,size,n);
    let staging:Uint8Array|undefined;
    Object.defineProperty(maps.image,'data',{enumerable:true,get:()=>staging??=pack()});
    maps.onUpdate=()=>{staging=undefined;};
    maps.colorSpace=T.SRGBColorSpace;
    maps.generateMipmaps=true;
    maps.minFilter=T.LinearMipmapLinearFilter;
    maps.magFilter=T.LinearFilter;
    maps.anisotropy=this.tops[0].map!.anisotropy;
    maps.needsUpdate=true;
    const material=this.tops[0].clone();
    material.emissiveIntensity=1;
    material.onBeforeCompile=shader=>{
      shader.uniforms.faces={value:maps};
      shader.vertexShader='attribute vec2 axis; attribute float gain; varying vec3 faceUV; varying float brightness;\n'+
        shader.vertexShader.replace('#include <uv_vertex>',`
          #include <uv_vertex>
          vec2 tc=mat2(axis.x,-axis.y,axis.y,axis.x)*(uv-.5)+.5;
          faceUV=vec3(tc.x,1.-tc.y,float(gl_InstanceID));
          brightness=gain;
          #ifdef USE_BUMPMAP
            vBumpMapUv=faceUV.xy;
          #endif
        `);
      const bump=T.ShaderChunk.bumpmap_pars_fragment.replace(/texture2D\( bumpMap, ([^)]+)\)/g,'texture(faces,vec3($1,faceUV.z))');
      shader.fragmentShader='uniform highp sampler2DArray faces; varying vec3 faceUV; varying float brightness;\n'+
        shader.fragmentShader.replace('#include <bumpmap_pars_fragment>',bump)
          .replace('#include <map_fragment>','vec4 printColor=texture(faces,faceUV); diffuseColor*=printColor;')
          .replace('#include <emissivemap_fragment>','totalEmissiveRadiance*=printColor.rgb*brightness;');
    };
    this.mesh=new T.InstancedMesh(new T.BufferGeometry(),material,n);
    this.mesh.instanceMatrix=rims.instanceMatrix;
    this.mesh.receiveShadow=true;this.mesh.renderOrder=1;
    this.mesh.boundingSphere=rims.boundingSphere;
    for(const top of this.tops)top.visible=false;
    this.sync();
  }
  sync(){
    const geo=this.tiles[0].geometry;
    if(geo!==this.source){
      this.source=geo;
      const face=geo.groups.find(g=>g.materialIndex===1)!;
      const copy=geo.clone();
      copy.clearGroups();copy.setDrawRange(face.start,face.count);
      copy.setAttribute('axis',this.axis);copy.setAttribute('gain',this.gain);
      this.mesh.geometry.dispose();this.mesh.geometry=copy;
      this.mesh.material.bumpMap=this.tops[0].bumpMap;
      this.mesh.material.needsUpdate=true;
    }
    let dirty=false;
    for(let i=0;i<this.tops.length;i++){
      const gain=Math.fround(this.tops[i].emissiveIntensity);
      if(this.gain.getX(i)!==gain){this.gain.setX(i,gain);dirty=true;}
    }
    if(dirty)this.gain.needsUpdate=true;
  }
  dispose(){
    this.maps.dispose();this.mesh.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();
    for(const top of this.tops)top.visible=true;
  }
}
