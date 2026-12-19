import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Una terrazza su ogni riva. Coordinate locali: il molo guarda verso -Z.
export function shoreline(span:number) {
  const box=new T.BoxGeometry().toNonIndexed(), rock=new T.DodecahedronGeometry(1);
  const canopy=new T.ConeGeometry(1,1,12).toNonIndexed();
  const post=new T.CylinderGeometry(1,1,1,8).toNonIndexed();
  const pieces:T.BufferGeometry[]=[];
  const frame=new T.Matrix4(), matrix=new T.Matrix4(), color=new T.Color();
  const cafes:T.Vector3[]=[],piers:T.Vector3[]=[];
  const lamps:T.Vector3[]=[], walks:T.Vector3[][]=[];
  function part(geo:T.BufferGeometry,hex:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0){
    matrix.makeRotationFromEuler(new T.Euler(rx,ry,0)).scale(new T.Vector3(w,h,d)).setPosition(x,y,z).premultiply(frame);
    const g=geo.clone().applyMatrix4(matrix);
    g.deleteAttribute('uv');
    const rgb=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    color.setHex(hex);
    for(let i=0;i<rgb.count;i++)rgb.setXYZ(i,color.r,color.g,color.b);
    g.setAttribute('color',rgb);
    // Una sola geometria, con finitura per vertice (legno, vetro, metallo, tetto e pietra).
    const kind=[0x9a5633,0xd78e50,0x573828,0x603620].includes(hex)?1:
      hex===0x29484d||hex===0x31c8cf?2:hex===0x284344?3:hex===0xab4025?4:0;
    g.setAttribute('finish',new T.BufferAttribute(new Float32Array(rgb.count).fill(kind),1));
    pieces.push(g);
  }
  for(let i=0;i<4;i++){
    const accent=[0xc44126,0x166c66,0xe68c23,0x32728a][i];
    const stone=0xffe6b5;
    frame.makeRotationY(i*Math.PI/2).multiply(new T.Matrix4().makeTranslation(
      [1.8,-1.4,-1.9,1.1][i],-.5,span/2+2.42)).multiply(new T.Matrix4().makeRotationY(.09*(i-1.5)));
    const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyMatrix4(frame);
    // Muro di contenimento in pietra, passeggiata e pontile.
    part(rock,0x495c58,0,-.17,.48,4.4,.51,1.65);
    part(rock,0x7f9e4b,0,.03,.62,4.18,.5,1.46);
    part(box,0xb08d70,0,.08,-.41,6.6,.38,.9);
    part(box,stone,0,.275,-.43,6.68,.075,.92);
    part(box,0x9a5633,1.22,.13,-1.28,.6,.095,1.05);
    for(const x of [.93,1.51])for(const z of [-1.76,-1.34,-.95])
      part(post,0x573828,x,.08,z,.043,.48,.043);
    for(let j=0;j<12;j++){
      part(box,0xd78e50,1.22,.186,-.88-j*.08,.59,.024,.069);
      const x=j*.55-3;
      part(box,0x81664e,x,.095,-.87,.05,.33,.045);
      if(j%3===0){
        part(post,0x284344,x,.57,-.8,.021,.51,.021);
        part(box,0xffdb7a,x,.85,-.8,.09,.13,.09);
        part(canopy,0x25383d,x,.95,-.8,.09,.08,.09);
        lamps.push(point(x,.85,-.8));
      }
    }
    piers.push(point(1.22,.21,-1.69));
    walks.push([point(-3,.32,-.53),point(3,.32,-.53)]);
    // Villa a persiane, doppia falda, terrazza e pergolato.
    const villa=i%2 ? 1.65 : -1.32;
    const h=.98+.14*(i%3);
    part(box,[0xe69d61,0xffdb8d,0xffb992,0xffe9cb][i],villa,.38+h/2,.74,2,h,1.18);
    for(const sign of [-1,1]){
      part(box,0xab4025,villa,h+.54,.74+sign*.34,2.24,.088,.78,sign*.43);
      part(box,0x9d3922,villa+sign*.78,h+.69,.88,.14,.38,.16);
    }
    part(box,0xde6331,villa,h+.71,.74,2.24,.072,.088);
    for(const dx of [-.72,-.24,.24,.72])for(const y of [.65,.38+h*.77]){
      part(box,0x29484d,villa+dx,y,.14,.17,.265,.035);
      part(box,stone,villa+dx,y-.145,.113,.265,.035,.075);
      for(const sign of [-1,1])part(box,0x1d6659,villa+dx+sign*.128,y,.12,.068,.266,.032);
      lamps.push(point(villa+dx,y,.11));
    }
    const cafe=-Math.sign(villa)*1.44;
    part(box,stone,cafe,.48,.71,1.7,.12,.84);
    part(box,0x31c8cf,cafe,.546,.71,1.54,.02,.69);
    for(const x of [cafe-.57,cafe+.36]){
      cafes.push(point(x,.48,-.13));
      part(post,0x603620,x,.59,-.13,.019,.55,.019);
      part(post,stone,x,.48,-.13,.15,.035,.15);
      part(canopy,accent,x,.83,-.13,.39,.2,.39);
      for(const sign of [-1,1]){
        part(box,0x603923,x+sign*.24,.39,-.13,.104,.15,.12);
        part(box,stone,x+sign*.24,.47,-.13,.12,.03,.13);
      }
    }
    for(const x of [-3.15,-2.81,-.19,.13,2.84,3.18]){
      const h=.48+.31*Math.abs(Math.sin(x*6+i));
      part(post,0x754028,x,.59,.49,.038,.66,.038);
      part(rock,0x135641,x,.53+h,.49,.18,h,.19);
      part(rock,0x337749,x-.042,.59+h,.46,.13,h*.87,.14);
    }
    for(let k=0;k<8;k++){
      const x=-3.6+k;
      part(rock,0x41695c,x,.13,1.92,.94,.67+.42*Math.cos(k+i),.86);
      part(rock,0x799041,x,.47,1.68,.73,.45,.68);
    }
  }
  const geo=mergeGeometries(pieces);
  for(const g of [...pieces,box,rock,post,canopy])g.dispose();
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.78}));
  mesh.receiveShadow=true;
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float finish; varying float surface; varying vec3 localPos;\n'+
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n surface=finish; localPos=position;');
    shader.fragmentShader='varying float surface; varying vec3 localPos;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      if(surface<.5){
        diffuseColor.rgb*=.965+.035*sin(dot(localPos,vec3(73.,101.,82.)));
      }else if(surface<1.5){
        roughnessFactor=.63;
        diffuseColor.rgb*=.91+.09*sin(localPos.z*115.+3.*sin(localPos.x*12.));
      }else if(surface<2.5){
        roughnessFactor=.16;
        diffuseColor.rgb+=vec3(.04,.08,.09);
      }else if(surface<3.5){
        metalnessFactor=.64;
        roughnessFactor=.29;
      }else{
        diffuseColor.rgb*=.83+.17*smoothstep(.03,.16,fract(localPos.y*23.));
      }`);
  };
  return {mesh,lamps,walks,cafes,piers};
}
