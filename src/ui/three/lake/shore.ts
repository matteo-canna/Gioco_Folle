import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Una terrazza su ogni riva. Coordinate locali: il molo guarda verso -Z.
export function shoreline(span:number) {
  const box=new T.BoxGeometry().toNonIndexed(), rock=new T.DodecahedronGeometry(1);
  const canopy=new T.ConeGeometry(1,1,12).toNonIndexed();
  const post=new T.CylinderGeometry(1,1,1,8).toNonIndexed();
  const pieces:T.BufferGeometry[]=[];
  const frame=new T.Matrix4(), matrix=new T.Matrix4(), color=new T.Color();
  const frames:T.Matrix4[]=[];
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
      [1.8,-1.4,-1.9,1.1][i],-2.1,span/2+2.42)).multiply(new T.Matrix4().makeRotationY(.09*(i-1.5)));
    frames.push(frame.clone());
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
    // I terrazzamenti seguono il riferimento locale di ogni riva.
    const timber=0x603620,iron=0x284344;
    for(let j=0;j<3;j++){
      part(rock,0x617369,0,.24+j*.24,2.7+j*.39,4.7-j*.42,.85,1.53);
      part(rock,0x799a49,0,.32+j*.24,2.7+j*.39,4.63-j*.42,.81,1.45);
      for(let k=0;k<12;k++)part(box,0xb89c77,-2.8+k*.49,.64+j*.26,1.66+j*.51,.48,.29,.26);
    }
    for(let k=0;k<12;k++){
      part(box,stone,0,.35+k*.074,-.25+k*.186,.58,.103,.19);
      for(const d of [-1,1])if(k%2===0)part(post,iron,d*.32,.54+k*.074,-.25+k*.186,.019,.37,.019);
    }
    for(const d of [-1,1])part(box,iron,d*.32,1.13,.77,.038,.045,2.4,-.38);
    for(let k=0;k<20;k++){
      part(box,k%3?stone:0xc9a786,-3+k*.32,.322,-.52,.305,.018,.34);
      part(box,0xd97544,villa-1+k*.105,h+.563,.395,.086,.093,.78,-.43);
      if(k%2===0)part(rock,0x418044,villa-.92+.025*Math.sin(k),.5+k*.056,.102,.105,.15,.076);
    }
    part(box,iron,villa,h+.405,.048,2.24,.058,.061);
    for(const d of [-1,1]){
      const x=villa+d*.47;
      part(box,stone,x,.61,-.005,.84,.05,.31);
      part(box,iron,x,.795,-.15,.84,.024,.021);
      for(let j=-3;j<=3;j++)part(box,iron,x+j*.123,.705,-.15,.016,.18,.016);
    }
    // Botteghe con vetrina, tenda a righe e insegna a bandiera.
    const shop=villa<0?2.97:-2.76;
    part(box,stone,shop,.76,.35,1.04,.93,.87);
    part(box,0x29484d,shop,.72,-.092,.87,.61,.038);
    part(box,timber,shop,.74,-.12,.048,.64,.04);
    for(let j=-4;j<=4;j++)part(box,j%2?stone:accent,shop+j*.12,1.08,-.24,.12,.064,.43,-.31);
    part(box,timber,shop,1.307,.02,.71,.253,.08);
    for(let j=-1;j<=1;j++)part(rock,j?accent:stone,shop+j*.19,1.31,-.04,.074,.081,.039);
    // Place du village, fontana e campanile.
    if(i===0){
      part(box,stone,0,1.35,2.88,2.4,.15,1.36);
      part(post,0xc3ac91,0,1.48,2.62,.45,.16,.45);
      part(post,0x48cece,0,1.57,2.62,.407,.031,.407);
      part(post,stone,0,1.75,2.62,.064,.39,.064);
      for(const x of [-.87,.87]){
        part(box,timber,x,1.56,2.64,.24,.082,.71);
        part(box,timber,x*1.12,1.69,2.64,.052,.23,.71);
      }
      part(box,stone,0,2.28,3.54,.78,1.79,.73);
      part(box,iron,0,3.03,3.16,.52,.36,.06);
      part(post,0xfff2d1,0,2.57,3.16,.255,.045,.255,Math.PI/2);
      part(canopy,accent,0,3.61,3.54,.68,.94,.68);
    }else if(i===1){
      for(const x of [-1,1])part(box,iron,x*.118,1.76,3.5,.047,.056,3.35,-.5);
      for(let k=0;k<15;k++)part(box,timber,0,1.006+k*.104,2.2+k*.19,.39,.055,.092);
      part(rock,0x547841,0,1.1,5,1.6,1.48,1.36);
    }else if(i===2){
      part(box,0xd8b18a,0,1.91,3.64,2.9,.94,1.08);
      for(const x of [-1.22,0,1.22]){
        part(post,stone,x,2.18,3.21,.362,1.62,.362);
        part(canopy,0xad4025,x,3.34,3.21,.465,.81,.465);
        part(box,iron,x,2.55,2.853,.088,.26,.043);
        part(box,0xffc942,x,2.57,2.826,.056,.16,.026);
      }
    }else{
      for(let j=0;j<9;j++)part(box,0x43b5c6,0,1.61-j*.046,4.24-j*.23,.49,.078,.26,-.2);
      part(box,0x55ccdd,0,.72,2.29,.49,1.1,.09);
      part(rock,0x41bacc,0,.33,1.89,.83,.11,.57);
    }
    for(const d of [-1,1]){
      const x=d*3.47;
      part(post,timber,x,.94,.38,.09,1.25,.09);
      for(let j=0;j<5;j++){
        const side=j%2?1:-1;
        part(box,timber,x+side*.17,1.08+.095*j,.38,.054,.5,.055,0,-side*.75);
        part(rock,j%2?0x447f39:0x65a743,x+side*.31,1.31+j*.09,.38+.22*Math.sin(j),.42,.42,.37);
        for(let k=0;k<3;k++)part(rock,0x70a743,x+side*(.35+k*.09),.99+j*.082,.28+.21*Math.sin(j),.072,.48,.077);
      }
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
  return {mesh,lamps,walks,cafes,piers,frames};
}
