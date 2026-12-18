import * as T from 'three';
import type { Terrain } from './diorama';

// I dettagli delle facciate vengono fusi insieme alle case da mergeStatic.
export function balconies(id: string) {
  const paints = new Map<number,T.MeshStandardMaterial>();
  const cube = new T.BoxGeometry();
  const bloom = new T.IcosahedronGeometry(1);
  return (g:T.Group,w:number,d:number,h:number) => {
    if (w < 0.19) return;
    const alpine = id === 'alpi', isle = id === 'venti';
    const style = Math.abs(Math.round(g.position.x*131+g.position.z*67)) % 4;
    const timber = alpine ? 0x61351f : isle ? [0x166a95,0x178682,0x2257a1,0x16568a][style]
      : [0x285951,0xae4731,0xb47c32,0x385265][style];
    const flower = alpine ? 0xed3931 : isle ? 0xe22586 : 0xff7252;
    const lip = d/2;
    const part = (color:number,x:number,y:number,z:number,a:number,b:number,c:number,round=false) => {
      if (!paints.has(color)) paints.set(color,new T.MeshStandardMaterial({color,roughness:0.87}));
      const mesh = new T.Mesh(round ? bloom : cube,paints.get(color));
      mesh.position.set(x,y,z);
      mesh.scale.set(a,b,c);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    // Profili diversi anche guardando il villaggio dall'alto.
    if(alpine){
      for(const side of [-1,1]){
        part(0xf4f8ff,0,h+d*.21,side*d*.26,w+.065,.018,d*.68).rotation.x=side*.69;
        part(timber,side*w*.32,h*.79,lip+.014,.016,h*.37,.02).rotation.z=side*.67;
      }
    } else if(isle){
      for(const side of [-1,1]){
        part(0xfff1ca,side*w*.43,h*.34,lip+.068,.024,h*.68,.024);
        part(timber,side*w*.43,h*.68,lip+.068,.038,.023,.038);
      }
      part(timber,0,h*.74,lip+.045,w*.99,.03,.13);
    } else {
      part(0xb85736,0,h+Math.min(.16,d*.42),0,w+.047,.021,.027);
      for(const side of [-1,1])
        part(timber,side*w*.35,h*.73,lip+.012,w*.093,h*.25,.02);
    }
    const y = h*0.52;
    const span = w*(alpine ? 1.04 : 0.76);
    part(timber,0,y,lip+0.03,span,0.015,0.075);
    part(timber,0,y+0.052,lip+0.062,span,0.012,0.012);
    const rails = Math.ceil(span/0.036);
    for(let i=0;i<=rails;i++) part(timber,span*(i/rails-0.5),y+0.026,lip+0.062,0.009,0.052,0.009);
    for(const s of [-1,1]) {
      const x = s*span*0.31;
      part(0xb85736,x,y+0.038,lip+0.074,span*0.27,0.024,0.026);
      part(0x36713b,x,y+0.055,lip+0.074,span*0.16,0.016,0.021,true);
      for(let j=-1;j<=1;j++) part(flower,x+j*span*0.094,y+0.067,lip+0.082,0.015,0.014,0.016,true);
      if(alpine) {
        part(timber,s*(w/2-0.01),h/2,lip+0.004,0.02,h,0.017);
        part(timber,x,y-0.025,lip+0.027,0.018,0.077,0.015).rotation.x=0.85;
      }
    }
    if(!alpine && style!==3) {
      // Tende a righe con bordo a festoni.
      for(let i=0;i<7;i++) {
        const color = i%2 ? 0xfff1ca : timber;
        const x = (i-3)*span/7;
        part(color,x,h-0.031,lip+0.044,span/7,0.009,0.099).rotation.x=0.37;
        part(color,x,h-0.059,lip+0.089,span/7,0.022,0.009);
      }
    }
  };
}

// Corolle, erbe e canneti condividono due sole chiamate di disegno.
export function gardens(t:Terrain,id:string,roads:T.CatmullRomCurve3[],clock={value:0}) {
  const alpine = id==='alpi', isle = id==='venti';
  const colors = alpine ? [0xffe664,0xfffcf4,0x7766db] : isle ? [0xeb54a0,0x996cde,0xfff6df] : [0xffad39,0xfb695e,0xfff5dd];
  const routes = roads.flatMap(r=>r.getPoints(70));
  let seed=947;
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const group=new T.Group();
  const blade=new T.InstancedMesh(new T.ConeGeometry(1,1,4),new T.MeshStandardMaterial({roughness:1}),3600);
  const flowers=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshStandardMaterial(),1200);
  // Movimento in coordinate locali, prima della matrice di ogni stelo.
  for(const mesh of [blade,flowers]){
    mesh.material.onBeforeCompile = shader=>{
      shader.uniforms.gardenTime=clock;
      shader.uniforms.sway={value:(isle? .009 : alpine? .0035 : .006)};
      shader.vertexShader='uniform float gardenTime,sway;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        #ifdef USE_INSTANCING
          float phase=dot(instanceMatrix[3].xz,vec2(1.8,.92));
          float offset=sway*sin(gardenTime*1.7+phase)*${mesh===blade?'clamp(position.y+.5,0.,1.)':'1.'};
          mvPosition.xyz += mat3(modelViewMatrix)*vec3(offset,0.,.48*offset);
          gl_Position=projectionMatrix*mvPosition;
        #endif
      `);
    };
    mesh.material.customProgramCacheKey=()=>mesh===blade?'grass':'flowers';
  }
  blade.count=flowers.count=0;
  const dummy=new T.Object3D(), tint=new T.Color();
  function insert(m:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,tilt:number,color:number) {
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,0,tilt);
    dummy.scale.set(w,h,w);
    dummy.updateMatrix();
    m.setMatrixAt(m.count,dummy.matrix);
    m.setColorAt(m.count++,tint.setHex(color));
  }
  for(let i=0;i<1100 && flowers.count<1150 && blade.count<3540;i++) {
    const cx=rand()*8.6-4.3, cz=rand()*8.6-4.3;
    if(t.isWater(cx,cz)||t.heightAt(cx,cz)>0.72) continue;
    const reeds = !isle && (t.isWater(cx+0.12,cz)||t.isWater(cx-0.12,cz)||t.isWater(cx,cz+0.12));
    if(!reeds && rand()>0.4) continue;
    if(routes.some(p=>(cx-p.x)**2+(cz-p.z)**2<0.056)) continue;
    for(let j=0;j<7;j++){
      const x=cx+rand()*0.22-0.11,z=cz+rand()*0.17-0.085;
      const y=t.heightAt(x,z);
      if(t.isWater(x,z)||y<(t.level??-1)+(isle?0.12:0.006)) continue;
      const h=(reeds?0.13:0.045)*(0.65+rand()*0.8);
      if (t.isWater(x-h*0.15,z) || t.isWater(x+h*0.15,z)) continue;
      for(const s of [-1,1]) insert(blade,x+s*h*0.15,y+h*0.4,z,0.012,h,-s*0.31,j%2?0x799835:0x447235);
      if(!reeds) insert(flowers,x,y+h*0.89,z,0.018,0.013,0,colors[i%3]);
    }
  }
  blade.receiveShadow=flowers.receiveShadow=true;
  group.add(blade,flowers);
  return group;
}
