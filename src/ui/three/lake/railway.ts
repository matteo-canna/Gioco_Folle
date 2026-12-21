import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const railRadius=3.54;
export const railSpeed=.34;

// Sull'anello ogni carrozza mantiene lo stesso angolo rispetto alla motrice.
// Un unico corpo rigido ruota attorno al centro del lago.
export function lakeTrain(seconds:{value:number}){
  const parts:T.BufferGeometry[]=[];
  const box=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,10);
  const iron=0x203042,brass=0xc99c59,red=0x9b2829;
  for(let j=0;j<6;j++){
    const angle=-j*.123;
    function part(shape:T.BufferGeometry,hex:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,rz=0,spoke=false){
      const g=shape.clone();
      g.scale(w,h,d).rotateX(rx).rotateZ(rz).translate(x,y,z+railRadius).rotateY(angle);
      const n=g.attributes.position.count,color=new T.Color(hex);
      const tint=new T.BufferAttribute(new Float32Array(3*n),3);
      for(let i=0;i<n;i++)tint.setXYZ(i,color.r,color.g,color.b);
      g.setAttribute('color',tint);
      // Centro del cerchione e angolo del vagone per i raggi rotanti.
      const axle=new T.BufferAttribute(new Float32Array(3*n),3);
      if(spoke)for(let i=0;i<n;i++)axle.setXYZ(i,x,angle,1);
      g.setAttribute('axle',axle);
      parts.push(g);
    }
    part(box,iron,0,1.04,0,.427,.044,.18);
    part(box,brass,0,1.066,0,.41,.016,.185);
    for(const side of [-1,1]){
      const x=side*.121;
      part(cylinder,iron,x,1.016,0,.044,.2,.044,Math.PI/2);
      part(box,brass,x,1.016,0,.071,.011,.204,0,0,true);
    }
    if(!j){
      part(cylinder,iron,.068,1.132,0,.072,.258,.072,0,Math.PI/2);
      for(const x of [-.034,.061,.18])part(cylinder,brass,x,1.132,0,.075,.016,.075,0,Math.PI/2);
      part(box,red,-.128,1.151,0,.144,.171,.179);
      part(box,0xffd18a,-.128,1.182,0,.077,.064,.185);
      part(box,iron,-.128,1.248,0,.178,.028,.21);
      part(cylinder,iron,.12,1.251,0,.031,.128,.031);
      part(cylinder,brass,.12,1.312,0,.041,.028,.041);
    }else{
      part(box,j===5?red:0x23504b,0,1.14,0,.394,.156,.186);
      part(box,0xe3d3b9,0,1.221,0,.401,.032,.204);
      part(box,0x75808a,0,1.244,0,.398,.018,.162);
      for(let i=-2;i<=2;i++)part(box,0xffce81,.072*i,1.15,0,.049,.062,.19);
    }
  }
  const geo=mergeGeometries(parts)!;
  for(const g of [...parts,box,cylinder])g.dispose();
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=seconds;
    shader.vertexShader='attribute vec3 axle; uniform float seconds;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      if(axle.z>.5){
        vec2 axis=vec2(cos(axle.y),-sin(axle.y));
        vec2 local=vec2(dot(position.xz,axis)-axle.x,position.y-1.016);
        float a=-seconds*${railRadius*railSpeed/.044};
        vec2 wheel=mat2(cos(a),sin(a),-sin(a),cos(a))*local;
        transformed.xz+=axis*(wheel.x-local.x);
        transformed.y+=wheel.y-local.y;
      }
    `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-espresso';
  return mesh;
}
