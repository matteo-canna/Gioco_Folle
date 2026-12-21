import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Dirigibile orientato lungo X, con elica di coda, pinne e cabina sospesa.
export function airship(seconds:{value:number}){
  const red=0x9d302c,bronze=0xad743c,ivory=0xffeed2,dark=0x27323b;
  const parts:T.BufferGeometry[]=[];
  function part(g:T.BufferGeometry,hex:number,prop=false){
    const c=new T.Color(hex);
    const n=g.attributes.position.count;
    const attr=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)attr.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',attr);
    g.setAttribute('propeller',new T.BufferAttribute(new Float32Array(n).fill(+prop),1));
    parts.push(g);
  }
  for(let i=0;i<16;i++){
    const shape=new T.SphereGeometry(1,3,20,Math.PI*i/8,Math.PI/8);
    part(shape.scale(.325,.87,.325).rotateZ(-Math.PI/2),i%4<2?red:ivory);
  }
  for(const x of [-.67,-.32,.32,.67]){
    const radius=.325*Math.sqrt(1-(x/.87)**2);
    part(new T.TorusGeometry(radius,.012,6,24).rotateY(Math.PI/2).translate(x,0,0),bronze);
    if(Math.abs(x)<.4)for(const d of [-1,1]){
      part(new T.BoxGeometry(.012,.22,.012).rotateZ(.35*Math.sign(x)).translate(x*.91,-.316,d*.079),dark);
    }
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    part(new T.BoxGeometry(.21,.22,.034).rotateZ(.4).translate(-.69,.216,0).rotateX(a),red);
    part(new T.BoxGeometry(.21,.046,.039).rotateZ(.4).translate(-.725,.3,0).rotateX(a),ivory);
  }
  part(new T.BoxGeometry(.62,.136,.19).translate(0,-.449,0),dark);
  part(new T.BoxGeometry(.585,.05,.16).translate(0,-.533,0),bronze);
  for(let i=-3;i<=3;i++)part(new T.BoxGeometry(.058,.071,.202).translate(i*.08,-.446,0),0xffcf84);
  part(new T.CylinderGeometry(.026,.026,.13,8).rotateZ(Math.PI/2).translate(-.918,0,0),bronze);
  for(let i=0;i<2;i++)part(new T.BoxGeometry(.021,.34,.036).rotateX(i*Math.PI/2).translate(-.966,0,0),dark,true);
  const geo=mergeGeometries(parts)!;
  for(const g of parts)g.dispose();
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=seconds;
    shader.vertexShader='attribute float propeller;uniform float seconds;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float a=seconds*13.*propeller;
      mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
      objectNormal.yz=spin*objectNormal.yz;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.yz=spin*position.yz;
    `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-dirigibile';
  mesh.scale.setScalar(.9);
  return mesh;
}

export function steer(mesh:T.Mesh,t:number){
  const a=t*.083+.86;
  mesh.position.set(9.2*Math.cos(a),3.29+.26*Math.sin(t*.62),-9.2*Math.sin(a));
  mesh.rotation.set(.052*Math.sin(t*.72),a+Math.PI/2,.095*Math.cos(t*.62),'YXZ');
}
