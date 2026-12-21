import * as T from 'three';

// Scie di luce nel cielo e lucciole intorno ai cristalli.
// Gli archi si formano dietro la città, fuori dalla traiettoria delle pedine.
export function festivities(seconds:{value:number}){
  const vertices:number[]=[],motion:number[]=[],tints:number[]=[],indices:number[]=[];
  function strip(x:number,y:number,z:number,angle:number,delay:number,hue:number,steps:number){
    const c=new T.Color(hue);
    for(let i=0;i<=steps;i++){
      const n=vertices.length/3;
      for(const sign of [-1,1]){
        vertices.push(x,y,z);
        motion.push(angle,delay,sign,i/steps);
        tints.push(c.r,c.g,c.b);
      }
      if(i)indices.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
  for(const sign of [-1,1]){
    for(let i=0;i<42;i++){
      const hue=sign===1?0xffcd6c:0xffaeec;
      strip(-7+sign*2.7,2.38,-7-sign*2.7,i*2.4,sign*.77,i%5?hue:0xfff5dc,8);
    }
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    for(const j of [-3,3,6])for(let f=0;f<3;f++){
      strip(7*Math.sin(a)+j*Math.cos(a),.34,7*Math.cos(a)-j*Math.sin(a),
        i*2.4+j+f*2.09,3+f*.23,f===1?0xffdfa1:0xdaffff,4);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('motion',new T.Float32BufferAttribute(motion,4));
  geo.setAttribute('tint',new T.Float32BufferAttribute(tints,3));
  geo.setIndex(indices);
  const mat=new T.ShaderMaterial({
    uniforms:{seconds},transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 motion;
      attribute vec3 tint;
      uniform float seconds;
      varying vec4 light;
      void main(){
        float a=motion.x,delay=motion.y,edge=motion.z,trail=motion.w;
        vec3 p=position;
        float alpha,width;
        vec2 axis;
        if(delay<2.){
          float t=mod(seconds+delay,8.5);
          if(t>1.86){
            light=vec4(0.);
            gl_Position=vec4(2.,2.,2.,1.);
            return;
          }
          float u=max(0.,t-.32*trail);
          float r=(1.-exp(-u*2.58))*(1.13+.31*sin(a*3.1));
          p+=vec3(.71*r*cos(a),r*sin(a)-u*u*.39,-.71*r*cos(a));
          width=.026*(1.-.77*trail);
          alpha=(1.-smoothstep(.41,1.86,t))*smoothstep(0.,.04,u);
          axis=vec2(-sin(a),cos(a));
        }else{
          float t=seconds*delay*.54+a-.37*trail;
          p+=vec3(.33*cos(t),.13+.23*sin(t*1.72+a),.33*sin(t));
          alpha=.26+.68*pow(.5+.5*cos(t*2.81),2.);
          width=.024*(1.-.86*trail);
          axis=vec2(sin(t),cos(t));
        }
        vec4 v=modelViewMatrix*vec4(p,1.);
        v.xy+=axis*edge*width;
        light=vec4(tint,alpha*(1.-trail));
        gl_Position=projectionMatrix*v;
      }
    `,
    fragmentShader:`
      varying vec4 light;
      void main(){gl_FragColor=light;}
    `
  });
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(geo,mat);
  mesh.name='lago-scintille';
  geo.boundingSphere=new T.Sphere(new T.Vector3(),14);
  return mesh;
}
