import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {observatory} from './horizon';

export const mill={x:-2.34,y:1.04,z:1.42,angle:.76};
export const wheel={x:-.56,y:.42,z:2.41,angle:.87};
const brass=0xe6b153,oak=0x66371f,iron=0x203539,cloth=0xffeed2;

// Le pale ruotano nel piano locale XY di ciascuna ruota. L'asse nello
// spazio del Lago, il perno e la velocità sono condivisi da tutti i suoi vertici.
export function mechanisms(seconds:{value:number},fallback?:T.Group){
  const parts:T.BufferGeometry[]=[];
  function rotor(x:number,y:number,z:number,yaw:number,tilt:number,speed:number,floating=false){
    const axis=new T.Vector3(0,0,1).applyEuler(new T.Euler(tilt,yaw,0,'YXZ'));
    function piece(shape:T.BufferGeometry,hex:number){
      const g=shape.rotateX(tilt).rotateY(yaw).translate(x,y,z);
      const n=g.attributes.position.count,color=new T.Color(hex);
      const tint=new T.BufferAttribute(new Float32Array(3*n),3);
      const pivot=new T.BufferAttribute(new Float32Array(4*n),4);
      const spin=new T.BufferAttribute(new Float32Array(4*n),4);
      for(let j=0;j<n;j++){
        tint.setXYZ(j,color.r,color.g,color.b);
        pivot.setXYZW(j,x,y,z,floating?observatory.phase:-1);
        spin.setXYZW(j,axis.x,axis.y,axis.z,speed);
      }
      g.setAttribute('color',tint);
      g.setAttribute('pivot',pivot);
      g.setAttribute('spin',spin);
      parts.push(g);
    }
    function bar(hex:number,x:number,y:number,z:number,w:number,h:number,d:number,a:number){
      piece(new T.BoxGeometry(w,h,d).translate(x,y,z).rotateZ(a),hex);
    }
    return {piece,bar};
  }
  const blades=rotor(mill.x+.29*Math.sin(mill.angle),mill.y,mill.z+.29*Math.cos(mill.angle),mill.angle,0,-.8);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    blades.bar(oak,0,.32,0,.037,.66,.033,a);
    blades.bar(cloth,.069,.407,.003,.121,.46,.017,a);
    blades.bar(0xa4392b,.069,.59,.014,.121,.042,.016,a);
    for(let j=0;j<4;j++)blades.bar(0xb88555,.069,.2+.144*j,.018,.14,.012,.014,a);
  }
  blades.piece(new T.CylinderGeometry(.076,.076,.13,12).rotateX(Math.PI/2),brass);
  // Il mulino Blender sostituisce solo il rotore a vento. La ruota idraulica
  // e gli anelli dell'osservatorio devono restare in movimento.
  const windParts=fallback?parts.splice(0):[];
  const paddles=rotor(wheel.x,wheel.y,wheel.z,wheel.angle,0,1.23);
  for(const z of [-.082,.082]){
    paddles.piece(new T.TorusGeometry(.285,.024,5,24).translate(0,0,z),oak);
    for(let i=0;i<4;i++)paddles.bar(0x9a5831,0,0,z,.036,.59,.034,i*Math.PI/4);
  }
  paddles.piece(new T.CylinderGeometry(.052,.052,.35,10).rotateX(Math.PI/2),brass);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    paddles.bar(i%2?0xb87944:0x82421f,0,.299,0,.042,.089,.235,a);
  }
  const {x,y,z}=observatory;
  for(let i=0;i<3;i++){
    const ring=rotor(x,y+1.95,z,.4+i*1.04,i*.66-.5,(i%2?-1:1)*(.46+.15*i),true);
    const r=.54+i*.169;
    ring.piece(new T.TorusGeometry(r,.024,6,40),i===1?iron:brass);
    ring.piece(new T.SphereGeometry(.094,10,7).translate(0,r,0),[0xff8f48,0xb6fcff,0xd18dff][i]);
    for(let j=0;j<12;j++)ring.bar(brass,0,r,0,.042,.104,.04,j*Math.PI/6);
  }
  const geo=mergeGeometries(parts)!;
  for(const part of parts)part.dispose();
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=seconds;
    shader.vertexShader=`
      attribute vec4 pivot,spin;
      uniform float seconds;
      vec3 revolve(vec3 v,float c,float s){
        return v*c+cross(spin.xyz,v)*s+spin.xyz*dot(spin.xyz,v)*(1.-c);
      }
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float cRot=cos(seconds*spin.w),sRot=sin(seconds*spin.w);
      objectNormal=revolve(objectNormal,cRot,sRot);
    `).replace('#include <begin_vertex>',`
      vec3 transformed=pivot.xyz+revolve(position-pivot.xyz,cRot,sRot);
      if(pivot.w>=0.) transformed.y+=.21*sin(seconds*.54+pivot.w*2.4);
    `);
  };
  if(fallback){
    const wind=new T.Mesh(mergeGeometries(windParts)!,mat);
    for(const g of windParts)g.dispose();
    fallback.add(wind);
  }
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-ruote';
  return mesh;
}
