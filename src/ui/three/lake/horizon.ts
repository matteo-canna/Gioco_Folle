import * as T from 'three';

// Isole distanziate dai quattro borghi. Fase e origine sono comuni
// a rocce, meccanismi dell’osservatorio e acqua che scende dalla rupe.
export const isles=[
  [8.6,-9.6,-.58], [12.4,8.5,.36], [-3.6,-15.8,-1.7],
  [-7.2,10.6,.39], [-11.9,-6.8,-.52], [6.8,-13.6,-1.36],
  [-10.1,5.6,.7], [12.3,4.7,-1.94], [-6.65,-11.7,.1], [5.4,13.2,-1.5]
].map(([x,z,y],phase)=>({x,z,y,phase}));
export const observatory=isles[4];

// Profili panoramici continui, calcolati alla creazione del mondo. La stessa
// lettura fornisce tre crinali e la densità della foschia sotto le isole.
export function mountainSky(dark:{value:number}){
  const n=2048;
  const data=new Uint8Array(4*n);
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n;
    for(let k=0;k<4;k++){
      const b=a+k*2.7;
      let h=0;
      for(let j=0;j<7;j++){
        const freq=(7+k*2)*2**j;
        h+=(.52-Math.abs(Math.sin(freq*b+1.4*Math.cos(3*b))))*.55**j;
      }
      data[4*i+k]=T.MathUtils.clamp(134+132*h,0,255);
    }
  }
  const ridge=new T.DataTexture(data,n,1);
  ridge.wrapS=T.RepeatWrapping;
  ridge.magFilter=ridge.minFilter=T.LinearFilter;
  ridge.needsUpdate=true;
  const mat=new T.ShaderMaterial({
    uniforms:{dark,ridge:{value:ridge}},side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir; uniform float dark; uniform sampler2D ridge;
    void main(){
      vec3 p=normalize(dir);
      float u=atan(p.x,p.z)*.15915494;
      vec4 profile=texture2D(ridge,vec2(u,.5));
      float h=p.y+.01*sin(p.x*11.+p.z*6.);
      float glow=exp(-abs(h+.201)*14.);
      vec3 col=mix(vec3(.017,.041,.105),vec3(.64,.385,.319),glow);
      float light=length(p-vec3(-.781,-.155,-.605));
      col+=vec3(.35,.114,.065)*glow*(.55+.45*sin(u*12.56637));
      col+=vec3(.97,.84,.59)*(1.-smoothstep(.012,.014,light)+.42*exp(-light*14.));
      float ribbon=h*128.+sin(56.54867*u)*2.+sin(87.96459*u+h*27.)+.58*sin(194.77874*u);
      col+=vec3(.14,.07,.07)*glow*smoothstep(.22,1.,sin(ribbon*.6)-.48*cos(ribbon*.29));
      float farLine=-.25+.146*profile.r;
      float midLine=-.29+.13*profile.g;
      float nearLine=-.35+.126*profile.b;
      col=mix(col,vec3(.16,.155,.235)+.13*glow,smoothstep(0.,.012,farLine-h));
      col=mix(col,vec3(.113,.097,.159)+.13*profile.g,smoothstep(0.,.009,midLine-h));
      col=mix(col,vec3(.079,.098,.19)+.13*profile.b,smoothstep(0.,.006,nearLine-h));
      float haze=smoothstep(.22,.44,-h+.065*profile.a);
      col=mix(col,vec3(.255,.293,.386),haze);
      col=mix(col,vec3(.095,.125,.23),smoothstep(.42,.89,-h));
      float bank=sin(p.x*11.+sin(p.z*21.))+cos(p.z*17.+p.x*6.)+.49*sin(p.x*33.+p.z*41.);
      col+=vec3(.055,.058,.068)*haze*smoothstep(-1.7,1.9,bank);
      // Di giorno il cielo è azzurro e i crinali sono al sole; il cielo di rame resta al tramonto e all'alba.
      float day=1.-smoothstep(.02,.3,dark);
      if(day>0.){
        vec3 blue=mix(vec3(.085,.3,.72),vec3(.6,.8,.93),exp(-abs(h+.22)*5.5));
        blue+=vec3(1.,.9,.66)*(1.-smoothstep(.012,.014,light)+.3*exp(-light*9.));
        float cirrus=smoothstep(.35,1.25,sin(ribbon*.21)+.5*sin(75.398*u-h*31.)+.3*sin(u*188.49));
        blue=mix(blue,vec3(.95,.97,.98),.5*cirrus*smoothstep(-.2,-.02,h));
        blue=mix(blue,mix(vec3(.4,.56,.72),vec3(.86,.9,.93),smoothstep(.62,.95,profile.r)*.8),smoothstep(0.,.012,farLine-h));
        blue=mix(blue,vec3(.2,.4,.46)+.16*profile.g,smoothstep(0.,.009,midLine-h));
        blue=mix(blue,vec3(.1,.3,.25)+.15*profile.b,smoothstep(0.,.006,nearLine-h));
        blue=mix(blue,vec3(.46,.71,.86),haze);
        blue=mix(blue,vec3(.13,.45,.62),smoothstep(.42,.89,-h));
        blue+=vec3(.1)*haze*smoothstep(-.6,1.9,bank);
        col=mix(col,blue,day);
      }
      gl_FragColor=vec4(mix(col,col*vec3(.2,.3,.58),dark),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  mat.addEventListener('dispose',()=>ridge.dispose());
  const sky=new T.Mesh(new T.SphereGeometry(76,40,24),mat);
  sky.renderOrder=90;
  return sky;
}

// Le cascate oscillano con le rispettive isole. Le striature e la schiuma
// scorrono nel materiale su un nastro per ogni cascata.
export function waterfalls(seconds:{value:number},dark:{value:number}){
  const pos:number[]=[],uv:number[]=[],phase:number[]=[],indices:number[]=[];
  for(const {x,z,y,phase:i} of isles){
    if(i%3===0)continue;
    const r=Math.hypot(x,z),c=z/r,s=x/r;
    for(let j=0;j<=16;j++){
      const t=j/16;
      const d=r-1.11-.86*(1-Math.exp(-9*t))-.21*t;
      for(const side of [-1,1]){
        const w=side*(.205+.042*Math.sin(i)+.094*t);
        pos.push(s*d+c*w,y+.36-5.8*t*t,c*d-s*w);
        uv.push((side+1)/2,t);
        phase.push(i);
      }
      const k=phase.length-2;
      if(j)indices.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('phase',new T.Float32BufferAttribute(phase,1));
  geo.setIndex(indices);
  const mat=new T.ShaderMaterial({uniforms:{seconds,dark},transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:`attribute float phase;uniform float seconds;varying vec2 stream;
      void main(){
        vec3 p=position;p.y+=.21*sin(seconds*.54+phase*2.4);
        stream=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`uniform float seconds,dark; varying vec2 stream;
      void main(){
        float x=stream.x,t=stream.y;
        float foam=.5+.5*sin(x*43.+sin(19.*x)+t*18.-seconds*9.);
        float fringe=smoothstep(.0,.19,min(x,1.-x))*(1.-smoothstep(.57,1.,t));
        vec3 color=mix(vec3(.16,.5,.61),vec3(.84,.95,1.),.29+foam*.36);
        gl_FragColor=vec4(color*(1.-.71*dark),fringe*(.64+.3*foam));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  mat.forceSinglePass=true;
  return new T.Mesh(geo,mat);
}

// Il bagliore resta intorno alla singola gemma. Nessuna sfocatura a schermo intero.
export function crystalLight(centers:{x:number,z:number,hue:number}[],seconds:{value:number}){
  const pos:number[]=[],colors:number[]=[],corners:number[]=[],indices:number[]=[];
  for(const {x,z,hue} of centers){
    const c=new T.Color(hue),k=pos.length/3;
    for(const sy of [-1,1])for(const sx of [-1,1]){
      pos.push(x,.36,z);
      colors.push(c.r,c.g,c.b);
      corners.push(sx,sy);
    }
    indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('tint',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('corner',new T.Float32BufferAttribute(corners,2));
  geo.setIndex(indices);
  const material=new T.ShaderMaterial({
    uniforms:{seconds},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`attribute vec2 corner; attribute vec3 tint; uniform float seconds;
    varying vec2 offset; varying vec3 hue;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      p.xy+=corner*.67;p.z+=.24;
      hue=tint*(.38+.16*sin(seconds*2.+position.x*5.+position.z))*smoothstep(2.,6.,-p.z);
      offset=corner;
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader:`varying vec2 offset; varying vec3 hue;
    void main(){
      float a=max(0.,1.-dot(offset,offset));
      float ray=max(0.,1.-abs(offset.x*offset.y)*240.);
      gl_FragColor=vec4(hue,a*a*a*(a+.28*ray*ray));
    }`
  });
  return new T.Mesh(geo,material);
}
