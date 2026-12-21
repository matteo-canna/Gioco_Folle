import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Una geometria per le sagome lontane. Le mongolfiere del panorama
// restano separate da quella selezionabile che sorvola il lago.
export function skyTraffic(seconds:{value:number}){
  const parts:T.BufferGeometry[]=[];
  function append(src:T.BufferGeometry,id:number,hex:number,wing=false){
    const g=src.index?src.toNonIndexed():src;
    if(g!==src)src.dispose();
    g.deleteAttribute('uv');
    const rgb=new T.Color(hex);
    const n=g.attributes.position.count;
    const tint=new T.BufferAttribute(new Float32Array(n*3),3);
    const route=new T.BufferAttribute(new Float32Array(n*2),2);
    for(let i=0;i<n;i++){
      tint.setXYZ(i,rgb.r,rgb.g,rgb.b);
      route.setXY(i,id,+wing);
    }
    g.setAttribute('color',tint);
    g.setAttribute('route',route);
    parts.push(g);
  }
  for(let i=0;i<3;i++){
    const hue=[0x963c37,0xf5a234,0x21716d][i];
    const profile=[[0,-.44],[.098,-.44],[.15,-.31],[.312,-.084],[.346,.09],[.29,.274],[.18,.377],[0,.41]];
    const points=profile.map(([x,y])=>new T.Vector2(x,y));
    for(let j=0;j<12;j++)append(new T.LatheGeometry(points,3,j*Math.PI/6,Math.PI/6),i,j%2?hue:0xffe6bc);
    append(new T.CylinderGeometry(.114,.112,.049,12).translate(0,-.447,0),i,0x5c3122);
    append(new T.CylinderGeometry(.114,.087,.134,8).translate(0,-.65,0),i,0x924e27);
    append(new T.CylinderGeometry(.121,.122,.028,8).translate(0,-.58,0),i,0xd19a48);
    for(let j=0;j<4;j++)append(new T.BoxGeometry(.012,.19,.012).translate(.095,-.521,0).rotateY(j*Math.PI/2),i,0x604537);
  }
  for(let id=3;id<12;id++){
    append(new T.SphereGeometry(1,7,5).scale(.103,.027,.039),id,0x403748);
    for(const d of [-1,1]){
      const points=[[.062,0,0],[.03,.026,.097],[-.103,.045,.243],[-.053,.02,.08],[-.056,0,0]];
      const vertices=[0,1,3,1,2,3,0,3,4].map(i=>new T.Vector3(points[i][0],points[i][1],d*points[i][2]));
      const wing=new T.BufferGeometry().setFromPoints(vertices);
      wing.computeVertexNormals();
      append(wing,id,0x282736,true);
      append(new T.BoxGeometry(.112,.014,.026).rotateY(d*.32).translate(-.098,0,d*.023),id,0x323142);
    }
  }
  const geo=mergeGeometries(parts)!;
  for(const g of parts)g.dispose();
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=seconds;
    shader.vertexShader='uniform float seconds; attribute vec2 route;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      float j=route.x;
      bool bird=j>2.5;
      float bearing=bird?seconds*.29+j*.091:seconds*.036+j*2.094+.67;
      float radius=bird?7.8+.36*abs(j-7.):15.8+j*.56;
      vec2 dir=vec2(sin(bearing),cos(bearing));
      vec2 horiz=vec2(dir.y,-dir.x);
      mat2 turn=mat2(horiz,dir);
      float motion=seconds*6.4+j*1.07;
      float flap=route.y*sign(position.z)*(.12+.72*sin(motion)*smoothstep(-.8,.4,sin(seconds*1.2+j)));
      mat2 roll=mat2(cos(flap),sin(flap),-sin(flap),cos(flap));
      objectNormal.zy=roll*objectNormal.zy;
      objectNormal.xz=turn*objectNormal.xz;
    `).replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.zy=roll*transformed.zy;
      transformed.xz=turn*transformed.xz;
      float altitude=bird?3.77+.13*sin(.42*motion):2.32+.34*sin(seconds*.41+j*7.);
      float facing=dot(dir,cameraPosition.xz)/max(.01,length(cameraPosition.xz));
      // Spariscono dietro la camera prima che attraversino il primo piano.
      transformed*=1.-smoothstep(.04,.44,facing);
      transformed+=vec3(dir.x*radius,altitude,dir.y*radius);
    `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-volo';
  mesh.frustumCulled=false;
  return mesh;
}
