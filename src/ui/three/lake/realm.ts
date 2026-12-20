import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Due lotti statici: roccia illuminata e inserti luminosi.
export function realm(side:number){
  const root=new T.Group(),solid:T.BufferGeometry[]=[],lit:T.BufferGeometry[]=[];
  const shapes=[new T.BoxGeometry(),new T.DodecahedronGeometry(1),new T.ConeGeometry(1,1,7),new T.CylinderGeometry(.34,1,1,9),new T.OctahedronGeometry()];
  function add(shape:number,tint:number,x:number,y:number,z:number,w:number,h:number,d:number,glow=false,turn=0,tilt=0){
    const src=shapes[shape],g=src.index?src.toNonIndexed():src.clone();
    g.scale(w,h,d).rotateZ(tilt).rotateY(turn).translate(x,y,z);
    const color=new T.Color(tint),n=g.attributes.position.count;
    const a=new T.BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)a.setXYZ(i,color.r,color.g,color.b);
    g.setAttribute('color',a);
    (glow?lit:solid).push(g);
  }
  const gems=[0x71ffff,0xff85c4,0xffc566,0xa695ff,0x68ffbd];
  const rim=side/2+.45;
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    for(let j=-6;j<=6;j++){
      const x=j*c+rim*s,z=rim*c-j*s;
      add(0,j%2?0x514b58:0x605965,x,-.16,z,.984,.28,.89,false,a);
      if(j%3===0 && j!==0){
        const hue=gems[(j+6+i)%5];
        for(let k=-1;k<=1;k++){
          const h=k?.27:.45;
          add(4,hue,x+k*.18*c,h*.77,z-k*.18*s,.13,h,.13,true,a,-k*.35);
          add(4,0xfffaff,x+k*.18*c,h*.92,z-k*.18*s,.071,h*.82,.071,true,a,-k*.35);
        }
        for(let k=0;k<5;k++)add(1,0x68834c,x+.31*Math.cos(k*2),0,z+.24*Math.sin(k*2),.15,.095,.15);
      }else if(j===0){
        add(0,0xffd69a,x,.015,z,1.08,.04,.68,false,a);
        for(const k of [-1,1])add(0,0xc28b59,x+k*.51*c,.062,z-k*.51*s,.105,.11,.73,false,a);
        for(let k=-2;k<=2;k++)add(0,0x854535,x+s*k*.09,.039,z+c*k*.09,.66-.07*Math.abs(k),.01,.018,false,a);
      }else for(let k=-2;k<=2;k++)add(0,0x64eefa,x+c*k*.19+s*.06*(k%2),-.013,z-s*k*.19+c*.06*(k%2),.21,.012,.018,true,a+.3*(k%2?1:-1));
    }
  }
  // Viadotto circolare con traversine, arcate e due binari continui.
  for(let i=0;i<144;i++){
    const a=i*Math.PI/72,c=Math.cos(a),s=Math.sin(a);
    add(0,0x645358,3.54*s,.91,3.54*c,.162,.076,.24,false,a);
    for(const r of [3.47,3.61])add(0,0xb7b5af,r*s,.965,r*c,.166,.024,.021,false,a);
    if(i%6===0){
      add(0,0x887567,3.54*s,.45,3.54*c,.16,.9,.2,false,a);
      add(0,0xb49b7c,3.54*s,.80,3.54*c,.34,.15,.23,false,a);
    }
  }
  // Cratere, colate che seguono il pendio e crinale innevato.
  add(3,0x58413c,.8,.68,2.52,.88,1.28,.88);
  add(1,0xff671f,.8,1.31,2.52,.31,.06,.31,true);
  for(let j=0;j<7;j++){
    const a=j*.897;
    for(let k=0;k<10;k++){
      const r=.295+.05*k,b=a+.044*Math.sin(k*2+j);
      add(1,k<4?0xffbe40:0xff5421,.8+r*Math.cos(b),1.31-k*.11,2.52+r*Math.sin(b),.034,.115,.034,true);
    }
  }
  for(let i=0;i<7;i++){
    const x=2.42+.55*Math.sin(i*4),z=-2.95+i*.46,h=1.05+.73*Math.sin(i*1.6)**2;
    add(2,0x778497,x,.22+h/2,z,.67,h,.73);
    add(2,0xf4fbff,x,.22+h*.76,z,.35,h*.51,.39);
  }
  for(let i=0;i<40;i++){
    const a=i*2.4,r=.78+.33*Math.sin(i*12),x=2.48+r*Math.sin(a),z=-1.52+1.57*r*Math.cos(a);
    const y=.42+.17*Math.sin(i*9);
    add(2,0x1d5152,x,y,z,.135,.58,.135);
    add(2,0xe1f6ff,x,y+.14,z,.093,.37,.093);
  }
  for(let i=0;i<11;i++){
    const a=i*2.4,r=Math.sqrt(i)*.28,x=-1.64+r*Math.cos(a),z=-1.42+r*Math.sin(a),h=2.28-r*1.38;
    add(0,0x334364,x,h/2,z,.28,h,.29,false,.75);
    for(let j=0;j<4;j++)add(0,gems[(i+j)%5],x+.173*Math.sin(.75+j*1.57),h*.55,z+.173*Math.cos(.75+j*1.57),.028,h*.76,.028,true,.75);
    for(let j=0;j<3;j++)add(0,gems[i%5],x,h*(.78+j*.08),z,.29,.042,.3,true,.75);
    add(2,0xbcecff,x,h+.13,z,.16,.29,.16,true);
  }
  for(let i=0;i<14;i++){
    const a=i*2.4,r=11+i%5,x=r*Math.sin(a),z=r*Math.cos(a),y=Math.sin(i*9)*1.3-.45;
    add(2,0x57465a,x,y-1.6,z,1.58,3,1.58,false,0,Math.PI);
    add(1,0x689359,x,y,z,1.72,.45,1.72);
    for(let j=0;j<8;j++){
      const u=x+Math.sin(j*4),v=z+Math.cos(j*4);
      add(2,0x22585a,u,y+.69,v,.32,.88,.32);
    }
    for(const k of [-1,1]){
      add(0,0xe9b986,x+k*.46,y+.81,z,.28,1.22,.28);
      add(2,0x5b417d,x+k*.46,y+1.69,z,.28,.66,.28);
      add(0,0xffdb8a,x+k*.46,y+1.13,z,.295,.13,.295,true);
    }
    add(0,0xecc394,x,y+.74,z,.73,1,.62);
    add(2,0x90345a,x,y+1.54,z,.64,.65,.64);
    add(0,0xffca65,x,y+.87,z,.76,.14,.65,true);
  }
  for(const list of [solid,lit]){
    const mesh=new T.Mesh(mergeGeometries(list)!,list===lit?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
    root.add(mesh);
    for(const g of list)g.dispose();
  }
  for(const g of shapes)g.dispose();
  const sky=new T.Mesh(new T.SphereGeometry(76,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
    void main(){vec3 p=normalize(dir);float h=p.y+.024*sin(p.x*19.)+.017*sin(p.z*31.);
    vec3 col=mix(vec3(.034,.046,.128),vec3(.94,.39,.22),exp(-abs(h+.26)*10.));
    col=mix(col,vec3(.18,.225,.36),smoothstep(.31,.75,-h));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`
  }));
  sky.renderOrder=90;root.add(sky);
  return root;
}
