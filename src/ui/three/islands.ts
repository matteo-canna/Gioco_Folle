import * as T from 'three';

// Piccoli diorami periferici in un solo buffer. Coordinate locali di ogni riva:
// x lungo il bordo, z verso il largo, zero verticale al pelo dell'acqua.
export function islands(id: string, span: number) {
  const pos: number[] = [], rgb: number[] = [];
  const rock = new T.DodecahedronGeometry(1);
  const cone = new T.ConeGeometry(1,1,7).toNonIndexed();
  const box = new T.BoxGeometry().toNonIndexed();
  const v = new T.Vector3(), tint = new T.Color();
  const frame = new T.Matrix4(), local = new T.Matrix4();
  function part(shape: T.BufferGeometry, color: number, x:number,y:number,z:number,
                w:number,h:number,d:number, lean=0, yaw=0, pitch=0) {
    local.makeRotationFromEuler(new T.Euler(pitch,yaw,lean)).scale(v.set(w,h,d))
      .setPosition(x,y,z).premultiply(frame);
    tint.setHex(color);
    const points=shape.getAttribute('position');
    for(let i=0;i<points.count;i++){
      v.fromBufferAttribute(points,i).applyMatrix4(local);
      pos.push(v.x,v.y,v.z);
      rgb.push(tint.r,tint.g,tint.b);
    }
  }
  for(let side=0;side<4;side++){
    for(const dir of [-1,1]){
      const size=dir===1 ? 1-side*.047 : .56+side*.055;
      const grove=dir<0 || side===2;
      const angle=Math.sin(side*4+dir)*.38;
      frame.makeRotationY(side*Math.PI/2).multiply(new T.Matrix4().makeTranslation(
        dir*span*(.28+.09*Math.sin(1+side+dir)),-.5,span/2+1.98+(dir===1 ? 0 : .62)
       )).multiply(new T.Matrix4().makeRotationY(angle)).scale(v.setScalar(size));
      part(rock,0x354754,0,-.12,0,1.42,.34,.86);
      part(rock,id==='venti'?0xffd186:id==='alpi'?0xa9d7e3:0x88af61,0,.035,0,1.31,.27,.76);
      for(const s of [-1,1]){
        part(rock,0x718992,s*1.38,.03,.17,.23,.21,.21);
        part(rock,0x516875,s*1.65,0,.03,.12,.13,.11);
      }
      if(grove && id==='lago'){
        for(const x of [-.72,-.34,.08,.54]){
          part(rock,0x214d45,x,.48,.05,.22,.38+.23*Math.cos(x*5),.23);
          part(rock,0x71a047,x+.16,.32,-.17,.23,.22,.22);
        }
        part(rock,0xd1ae83,.95,.16,-.25,.25,.23,.22);
      } else if(id==='alpi'){
        for(const s of [-1,1]){
          const h=(s===dir ? 1.36 : .91)*(grove ? .57 : 1);
          part(cone,0x647591,s*.37,.16+h/2,.12,.7,h,.64);
          part(cone,0xf3fbff,s*.37,.16+h*.8,.12,.29,h*.42,.27);
        }
        for(const x of [-.87,-.57,.76]){
          part(cone,0x155955,x,.48,-.29,.21,.72,.21);
          part(cone,0xc0ebe5,x,.71,-.29,.13,.35,.13);
        }
      } else if(id==='venti'){
        for(const s of [-1,1]){
          if(grove && s<0) continue;
          const h=s===dir ? 1.05 : .68;
          part(box,0xa06036,s*.4,.2+h/2,0,.09,h*1.04,.09,-s*.2);
          for(let i=0;i<7;i++){
            const a=i*Math.PI*2/7;
            part(rock,i%2?0x23945c:0x77ba42,s*(.4+h*.2)+.24*Math.cos(a),
              .21+h,-.24*Math.sin(a),.39,.068,.126,-.28,a);
          }
        }
        part(rock,0xe27551,.08,.23,-.52,.23,.18,.19);
      } else {
        for(const x of [-.92,-.65,.78]){
          part(rock,0x165542,x,.51,.04,.15,x===-.65?.59:.42,.16);
          part(rock,0x468951,x-.03,.68,.04,.12,.32,.13);
        }
        part(box,0xffdb9a,.06,.47,.03,.78,.46,.54);
        for(const s of [-1,1]){
          part(box,0xb73b21,.06,.79,s*.165,.94,.085,.42,0,0,s*.47);
          part(box,0x294b56,.06+s*.18,.45,-.25,.25,.32,.036);
          part(box,0x965c37,.06+s*.28,.14,-.84,.06,.36,.06);
        }
        part(box,0xca8853,.06,.22,-.65,.64,.07,.74);
      }
    }
  }
  rock.dispose(); cone.dispose(); box.dispose();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.88}));
  mesh.name='Rive';
  mesh.receiveShadow=true;
  return mesh;
}
