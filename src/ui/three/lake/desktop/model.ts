import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {railRadius,railSpeed} from '../railway';
import {transportMaterial,villageLights,heritageStone,cityGlass,forestWind,snowRock,fallingWater,lakeWater,moltenRock,reedWind,type Weather} from './materials';
import source from './lago.glb?url';

// L'import dinamico di questo modulo è esclusivo di --mode desktop.
// Una sola scena per partita, nessuna richiesta remota e nessun caricamento per turno.
export async function desktopLago(normals:T.Texture, weather:Weather) {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const {scene}=await loader.loadAsync(source);
  const parts=new Map<string,T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>>();
  const textures=new Set<T.Texture>();
  const materials=new Set<T.MeshStandardMaterial>();
  const casters:T.Mesh[]=[];
  const paddle={value:0};
  const vehicles=['Espresso','Piroscafo','Regata','Brezza'];
  scene.traverse(o=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial))return;
    parts.set(o.name,o);
    materials.add(o.material);
    for(const v of Object.values(o.material))if(v instanceof T.Texture)textures.add(v);
  });
  const dispose=()=>{
    scene.removeFromParent();
    for(const mesh of parts.values()){
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    for(const material of materials)material.dispose();
    // Una sola copia delle texture condivise fra terreno e ponte.
    // La normale dell'acqua appartiene alla città e rimane nella sua cache.
    for(const texture of textures){
      texture.dispose();
      if(typeof ImageBitmap!=='undefined' && texture.image instanceof ImageBitmap)texture.image.close();
    }
  };
  try{
    for(const name of ['Vulcano','Ponte','Lava','Rive','Acqua','Binari','Traversine','Canneto','Cascate',
      'Vette','Terrazze','Metropoli','Bosco','Castello','Villaggio','Mulino','Pale','Finestre','Approdi','Arcipelago','Geodi','Drago',...vehicles]){
      const mesh=parts.get(name);
      if(!mesh || !mesh.geometry.hasAttribute('color') || !mesh.geometry.hasAttribute('uv'))
        throw new Error('Dati del Lago incompleti per '+name);
      const mat=mesh.material;
      mesh.matrixAutoUpdate=false;
      mesh.updateMatrix();
      mesh.receiveShadow=true;
      mesh.userData.fixedLake=!['Lava','Acqua','Canneto','Cascate','Bosco','Metropoli','Pale','Finestre','Arcipelago','Geodi','Drago',...vehicles].includes(name);
      if(mat.map)mat.map.anisotropy=4;
      if(mat.normalMap)mat.normalMap.anisotropy=4;
      if(name==='Arcipelago'||name==='Geodi'){
        mat.customProgramCacheKey=()=>name;
        mat.onBeforeCompile=shader=>{
          shader.uniforms.seconds=weather.time;
          shader.vertexShader='uniform float seconds;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n'+(name==='Arcipelago'?'transformed.y+=.21*sin(seconds*.54+uv.x*2.4);':
            'vColor.rgb*=1.35+.55*sin(seconds*1.73+uv.x-position.y*5.);'));
          if(name==='Geodi')shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
            'totalEmissiveRadiance+=.72*vColor.rgb;');
        };
      }else if(vehicles.includes(name)){
        transportMaterial(mat,weather,name==='Espresso',paddle,railRadius,railSpeed);
        // Il piroscafo e le vele in Blender sono già in acqua. In partita il
        // riferimento locale è dato dalla rotta, inclusi rollio e beccheggio.
        if(name!=='Espresso'){
          mesh.position.set(0,0,0);
          mesh.rotation.set(0,0,0);
          mesh.scale.setScalar(1);
          mesh.updateMatrix();
        }
      }else if(name==='Acqua'){
        lakeWater(mat,normals,weather);
        mesh.renderOrder=2;
      }else if(name==='Lava'){
        moltenRock(mat,weather.time);
      }else if(name==='Cascate'){
        fallingWater(mat,weather.time);
      }else if(name==='Finestre'){
        villageLights(mat,weather);
      }else if(name==='Pale'){
        // La vela chiara deve essere leggibile anche guardando dalla montagna.
        mat.side=T.DoubleSide;
        mesh.rotation.reorder('YXZ');
      }else if(name==='Canneto'){
        reedWind(mat,weather.time);
      }else{
        mat.side=T.FrontSide;
        if(name==='Metropoli')cityGlass(mat,weather);
        if(name==='Bosco')forestWind(mat,weather);
        if(name==='Vette')snowRock(mat);
        if(['Castello','Villaggio','Mulino'].includes(name))heritageStone(mat,name==='Castello');
        if(['Ponte','Vulcano','Vette','Terrazze','Metropoli','Bosco','Castello','Villaggio','Mulino'].includes(name)){
          mesh.castShadow=true;
          casters.push(mesh);
        }
      }
    }
    scene.updateMatrixWorld(true);
    // Il treno conserva assi e ruote locali. Dal ferro esportato ricaviamo
    // il dislivello rispetto al binario originale, anche dopo la compressione.
    const rails=parts.get('Binari')!.geometry;
    if(!rails.boundingBox)rails.computeBoundingBox();
    const railOffset=rails.boundingBox!.max.y-.974;
    // L'asse Z è locale alla navicella orientata da Blender. Nessun aggiornamento
    // dei buffer o nuova allocazione durante la rotazione delle quattro vele.
    const blades=parts.get('Pale')!;
    const train=parts.get('Espresso')!;
    const boats=vehicles.slice(1).map(name=>parts.get(name)!);
    const animate=(t:number)=>{
      train.rotation.y=railSpeed*t;
      train.updateMatrix();
      blades.rotation.z=.39-.8*t-.068*Math.sin(1.13*t);
      blades.updateMatrix();
    };
    const dragon=parts.get('Drago')!;
    dragon.removeFromParent();
    const uv=dragon.geometry.attributes.uv;
    const wing=new Float32Array(uv.count);
    for(let i=0;i<wing.length;i++)wing[i]=uv.getX(i);
    dragon.geometry.setAttribute('wing',new T.BufferAttribute(wing,1));
    dragon.geometry.boundingSphere=new T.Sphere(new T.Vector3(),2.3);
    return {dragon,scene,casters,dispose,railOffset,animate,train,boats,paddle};
  }catch(error){
    dispose();
    throw error;
  }
}
