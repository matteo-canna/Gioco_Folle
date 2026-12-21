import * as T from 'three';
import {lakePrefs} from '../../../lakePrefs';

type Signal = T.IUniform<number>;
export type Weather = {time:Signal, dark:Signal, rain:Signal, leaves:T.IUniform<T.Color>};

// La superficie esportata da Blender usa i tre canali di colore come dati.
// R = profondità, G = luce residua presso le pile, B = prossimità al vulcano.
export function lakeWater(mat:T.MeshStandardMaterial, normals:T.Texture, weather:Weather) {
  mat.color.set(0xffffff);
  mat.side=T.FrontSide;
  mat.metalness=.065;
  mat.roughness=.235;
  mat.normalMap=normals;
  mat.transparent=true;
  mat.depthWrite=true;
  mat.vertexColors=true;
  mat.customProgramCacheKey=()=>'mac-riva';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=weather.time;
    shader.uniforms.dark=weather.dark;
    shader.uniforms.shower=weather.rain;
    shader.vertexShader='varying vec2 lakeXZ; varying float plunge; uniform float seconds;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      lakeXZ=position.xz;
      float swell=sin(lakeXZ.x*6.4+seconds*1.35)*cos(lakeXZ.y*8.6-seconds*1.09);
      // Un solo calcolo per vertice anche a risoluzione Retina.
      plunge=min(length(lakeXZ-vec2(-1.78,.82)),length(lakeXZ-vec2(1.21,-.78)));
      float ringWave=sin(plunge*49.-seconds*5.7)*(1.-smoothstep(.09,.62,plunge));
      transformed.y+=.0048*swell+.004*ringWave;
    `);
    shader.fragmentShader='varying vec2 lakeXZ; varying float plunge; uniform float seconds,dark,shower;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        float depthFactor=smoothstep(.03,.89,vColor.r);
        float shallow=1.-smoothstep(.06,.39,vColor.r);
        vec3 shelf=mix(vec3(.205,.325,.247),vec3(.06,.232,.249),smoothstep(.0,.28,vColor.r));
        diffuseColor.rgb=mix(shelf,vec3(.023,.08,.151),depthFactor);
        diffuseColor.a=mix(.63,.91,smoothstep(.04,.54,vColor.r));
      `)
      .replace('#include <normal_fragment_maps>',`
        // Due scale di increspature, senza un secondo passaggio sul lago.
        vec2 rippleA=texture2D(normalMap,vNormalMapUv+seconds*vec2(.014,.021)).xy-.5;
        vec2 rippleB=texture2D(normalMap,vec2(lakeXZ.y,-lakeXZ.x)*.94+seconds*vec2(.027,-.036)).xy-.5;
        vec2 slope=.37*rippleA+.22*vec2(-rippleB.y,rippleB.x);
        normal=normalize(tbn*vec3(slope,1.));
      `)
      .replace('#include <opaque_fragment>',`
        float shade=vColor.g;
        float ripples=dot(rippleB,vec2(4.,3.));
        float fade=1.-.81*dark;
        float sun=sin(21.*lakeXZ.x+seconds*1.43+ripples)+sin(18.*lakeXZ.y-seconds*1.14+rippleA.x*4.);
        float caustic=1.-smoothstep(.012,.205,abs(sun));
        float swash=sin(36.*vColor.r+1.94*seconds+ripples);
        float foam=(1.-smoothstep(.026,.175,vColor.r))*smoothstep(-.23,.86,swash+rippleA.y);
        float impact=1.-smoothstep(.07,.24,plunge+.038*ripples);
        float front=sin(plunge*49.-seconds*5.7+1.6*ripples);
        float rings=(1.-smoothstep(.14,.55,plunge))*smoothstep(.72,.98,front);
        float glint=smoothstep(.35,.52,rippleA.x-rippleB.y+.105*ripples);
        float rim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight*=shade;
        outgoingLight+=vec3(.149,.31,.33)*fade*shade*(.31*caustic*shallow+rim*rim);
        outgoingLight+=vec3(.37,.51,.61)*fade*(foam*.79+rings*.68+glint*shade);
        outgoingLight=mix(outgoingLight,vec3(.61,.79,.82)*fade,impact*(.74+.13*front));
        diffuseColor.a=max(diffuseColor.a,impact);
        // I riflessi rossi restano localizzati attorno alla sponda calda.
        outgoingLight+=vec3(.113,.029,.006)*vColor.b*(.62+smoothstep(.43,1.36,sun));
        if(shower>.5){
          vec2 pos=lakeXZ*4.6;
          float seed=fract(dot(floor(pos),vec2(.3811,.7761)));
          float age=fract(seconds*1.59+seed*3.);
          float radius=length(fract(pos)-.5);
          float ring=1.-smoothstep(.008,.045,abs(radius-age*.45));
          outgoingLight+=vec3(.41,.56,.63)*ring*(1.-age)*fade*step(.4,seed);
        }
        #include <opaque_fragment>
      `);
  };
}

export function moltenRock(mat:T.MeshStandardMaterial,time:Signal) {
  mat.customProgramCacheKey=()=>'mac-magma';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=time;
    shader.vertexShader='varying vec2 stream;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stream=uv;
    `);
    shader.fragmentShader='varying vec2 stream; uniform float seconds;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        vec2 p=stream-vec2(2.5,.5);
        // Le due isole UV distinguono la superficie della caldera dai rivoli.
        float pool=step(1.5,stream.x);
        float edge=mix(abs(2.*stream.x-1.),length(p)*1.95,pool);
        float u=mix(stream.x,p.x+.21*sin(6.*p.y+seconds*.74),pool);
        float v=mix(stream.y,length(p)+.1*sin(6.*p.x-seconds*.52),pool);
        float pulse=sin(26.*v-2.7*seconds+sin(11.*u+16.*v));
        float eddy=cos(17.*u+32.*v-3.1*seconds);
        float crust=smoothstep(.44,.91,edge+.13*pulse+.075*eddy);
        float heat=clamp(.24+.61*vColor.g+.13*pulse+.12*eddy,0.,1.);
        diffuseColor.rgb*=mix(.32,.048,crust);
        totalEmissiveRadiance=mix(vec3(.64,.039,.001),vec3(2.75,.65,.028),heat);
        totalEmissiveRadiance+=vec3(.69,.53,.24)*smoothstep(.71,.95,heat);
        totalEmissiveRadiance*=1.-.94*crust;
      `);
  };
}

export function fallingWater(mat:T.MeshStandardMaterial,time:Signal) {
  mat.customProgramCacheKey=()=>'mac-cascate';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=time;
    shader.vertexShader='varying vec2 pathUV; uniform float seconds;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        pathUV=uv;
        if(uv.x>8.){
          float a=6.283185*(uv.x-9.);
          float t=fract(seconds*1.72+uv.y);
          transformed.y+=t*(1.-t)*(.48+.19*sin(7.*a));
          transformed.xz+=vec2(cos(a),sin(a))*t*.157;
        }else{
          float swing=sin(31.*uv.y-8.*seconds+uv.x*9.);
          transformed.y+=.006*swing*sin(3.14159*uv.y);
        }
      `);
    shader.fragmentShader='varying vec2 pathUV; uniform float seconds;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float v=pathUV.y;
        float u=pathUV.x+.02*sin(v*13.-seconds*3.);
        float stripes=sin(u*43.+sin(13.*u)+v*5.);
        float current=sin(v*34.-seconds*9.1+stripes*2.);
        float spray=smoothstep(.42,.94,stripes*.56+current*.47);
        float ledge=1.-smoothstep(.0,.116,abs(v-.59));
        float white=clamp(.57*spray+.19*current+.46*ledge+.61*smoothstep(.83,1.,v),0.,1.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.963,1.),white);
      `);
  };
}

export function reedWind(mat:T.MeshStandardMaterial,time:Signal) {
  mat.customProgramCacheKey=()=>'mac-giunchi';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=time;
    shader.vertexShader='uniform float seconds;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float top=smoothstep(.11,.24,position.y);
      transformed.x+=.028*top*sin(2.1*seconds+position.x*5.2+position.z);
      transformed.z+=.012*top*cos(1.63*seconds+position.z*5.4);
    `);
  };
}

// Le luci di ogni piano, il percorso sul fianco della montagna e la ruota
// sono nello stesso lotto. Le UV oltre la griglia delle finestre indicano il tipo.
export function cityGlass(mat:T.MeshStandardMaterial,weather:Weather) {
  mat.customProgramCacheKey=()=>'mac-quartiere';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=weather.time;
    shader.uniforms.dark=weather.dark;
    shader.vertexShader='varying vec3 facade; uniform float seconds;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        facade=vec3(uv,position.y);
        if(uv.x>11.5 && uv.x<13.5){
          vec3 center=vec3(-.906,.695,-1.278);
          vec3 axis=normalize(vec3(.64,0.,-.768375));
          vec3 up=vec3(0.,1.,0.);
          float theta=seconds*.34;
          vec2 dir=vec2(dot(position-center,axis),position.y-center.y);
          // La traslazione del perno lascia ogni cabina verticale.
          if(uv.x>12.5)dir=.307*vec2(cos(6.283185*uv.y),sin(6.283185*uv.y));
          vec2 delta=mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*dir-dir;
          transformed+=axis*delta.x+up*delta.y;
        }
      `);
    shader.fragmentShader='varying vec3 facade; uniform float seconds,dark;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        vec2 cell=facade.xy;
        // Filtraggio dei montanti in funzione della dimensione a schermo.
        vec2 pixel=max(fwidth(cell),vec2(.001));
        if(cell.x<9.){
          vec2 edge=abs(fract(cell)-.5);
          vec2 panes=1.-smoothstep(vec2(.42,.384)-.5*pixel,vec2(.42,.384)+.5*pixel,edge);
          float detail=1.-smoothstep(.42,1.08,max(pixel.x,pixel.y));
          float mask=mix(.64,panes.x*panes.y,detail);
          vec2 id=floor(cell);
          float hash=fract(dot(id,vec2(.37581,.63572))+.146*id.x*id.y+vColor.b*4.);
          float shine=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float altitude=smoothstep(.35,2.4,facade.z);
          vec3 sky=mix(vec3(.03,.07,.092),vec3(.39,.66,.82),altitude);
          vec3 tint=mix(vColor.rgb,sky,.31+.42*shine*shine);
          diffuseColor.rgb=mix(vec3(.033,.054,.072),tint,mask);
          float occupied=mix(.22,smoothstep(.73,.82,hash),detail);
          vec3 lamps=mix(vec3(.38,.86,1.),vec3(1.,.61,.24),step(.88,hash));
          totalEmissiveRadiance=mask*(lamps*occupied*(.21+dark*1.14)+tint*.21);
        }else if(cell.x>13.5){
          float chase=fract(cell.y-seconds*.21);
          float train=1.-smoothstep(.01,.18,chase);
          totalEmissiveRadiance=vColor.rgb*(.54+train*1.73+.22*dark);
        }else{
          float beacon=.82+.17*sin(seconds*1.64+cell.x*29.+facade.z*1.7);
          totalEmissiveRadiance=vColor.rgb*beacon*(1.12+.31*dark);
        }
      `);
  };
}

export function forestWind(mat:T.MeshStandardMaterial,weather:Weather) {
  const sway={value:1};
  mat.onBeforeRender=()=>{sway.value=lakePrefs.trees===50?0:1;};
  mat.customProgramCacheKey=()=>'mac-bosco';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=weather.time;
    shader.uniforms.sway=sway;
    shader.uniforms.rain=weather.rain;
    shader.uniforms.leafTone=weather.leaves;
    shader.vertexShader='uniform float seconds,sway,rain; uniform vec3 leafTone;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        #include <color_vertex>
        vColor.rgb=mix(vColor.rgb,leafTone*(.26+.93*vColor.g),.46*clamp(uv.y,0.,1.));
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float phase=position.x*2.15+position.z*1.11;
        float gust=sin(seconds*1.8+phase)*(.74+.26*cos(seconds*.77-phase));
        float flutter=sin(seconds*3.59+phase*2.8+position.y*12.);
        transformed.xz+=sway*uv.x*(.012+rain*.005)*vec2(gust+.24*flutter,.52*gust-.15*flutter);
      `);
  };
}

export function snowRock(mat:T.MeshStandardMaterial) {
  mat.customProgramCacheKey=()=>'mac-neve';
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      // Grana visibile sul granito, diffusa e più sottile sulla neve.
      #include <map_fragment>
      float powder=smoothstep(.39,.81,vColor.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),powder*.81);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,nonPerturbedNormal,.63*powder));
    `);
  };
}

// Le fughe seguono l'altezza degli edifici. Scompaiono gradualmente quando le
// pietre diventano più piccole di un pixel, evitando lo sfarfallio in panoramica.
export function heritageStone(mat:T.MeshStandardMaterial,fortress:boolean) {
  mat.customProgramCacheKey=()=>fortress?'mac-castello':'mac-intonaco';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 wallCoord;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        wallCoord=vec3(dot(position.xz,vec2(normal.z,-normal.x)),position.y,abs(normal.y));
      `);
    shader.fragmentShader='varying vec3 wallCoord;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>', `
        #include <map_fragment>
        // Intonaco con una leggera trama minerale, pietra più ruvida in quota.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),${fortress?'.41':'.59'});
        ${fortress?`
          vec2 row=wallCoord.xy*vec2(8.7,18.3);
          vec2 footprint=max(fwidth(row),vec2(.001));
          row.x+=.5*mod(floor(row.y),2.);
          vec2 distToJoint=abs(fract(row+.5)-.5);
          vec2 joint=smoothstep(vec2(.012),vec2(.034,.061)+.5*footprint,distToJoint);
          float detail=(1.-smoothstep(.23,.94,max(footprint.x,footprint.y)))
            *(1.-smoothstep(.19,.62,wallCoord.z))*smoothstep(.12,.33,vColor.r);
          float tone=fract(dot(floor(row),vec2(.317,.716)));
          diffuseColor.rgb*=1.+detail*(.12*(tone-.5)-.4*(1.-joint.x*joint.y));
        `:''}
      `);
  };
}

// Finestre con soglie di accensione distinte e vessilli in un unico materiale.
export function villageLights(mat:T.MeshStandardMaterial,weather:Weather) {
  mat.side=T.DoubleSide;
  mat.customProgramCacheKey=()=>'mac-borgo-vivo';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=weather.time;
    shader.uniforms.nightLevel=weather.dark;
    shader.vertexShader='uniform float seconds; varying float windowKey;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        windowKey=uv.x;
        if(uv.x>1.5){
          float freeEnd=uv.x-2.;
          float fold=9.*freeEnd-seconds*4.2+position.x*5.;
          transformed.z+=freeEnd*(.038*sin(fold)+.012*sin(2.1*fold+uv.y));
          transformed.y+=.013*freeEnd*cos(5.3*freeEnd-seconds*2.35);
        }
      `);
    shader.fragmentShader='uniform float nightLevel; varying float windowKey;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        if(windowKey<1.5){
          float start=.17+.52*windowKey;
          float lit=smoothstep(start,start+.145,nightLevel);
          vec3 warm=mix(vec3(1.,.36,.083),vec3(1.,.754,.38),windowKey);
          totalEmissiveRadiance=warm*lit*(1.17-.38*windowKey);
          diffuseColor.rgb*=1.-.78*lit;
        }
      `);
  };
}

// L'armamento è statico. Per treno e battelli bastano il tempo della scena e
// l'angolo del piroscafo. Nessuna matrice per singola ruota, biella o vela.
export function transportMaterial(mat:T.MeshStandardMaterial, weather:Weather,
  train:boolean, paddle:Signal, radius:number, speed:number) {
  mat.side=train ? T.FrontSide : T.DoubleSide;
  mat.customProgramCacheKey=()=>train?'mac-espresso':'mac-navigazione';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seconds=weather.time;
    shader.uniforms.paddleAngle=paddle;
    shader.uniforms.nightLevel=weather.dark;
    const trainMotion=`
      // UV.x da 1 a 7 identifica la tangente della carrozza. UV.y è l'ascissa locale.
      if(uv.x>.5 && uv.x<7.5){
        float theta=-.123*(uv.x-1.);
        vec2 axis=vec2(cos(theta),-sin(theta));
        vec2 delta=vec2(dot(position.xz,axis)-uv.y,position.y-.832);
        vec2 shift=spin*delta-delta;
        transformed.xz+=axis*shift.x;
        transformed.y+=shift.y;
      }else if(abs(uv.x-8.)<.1){
        transformed.xy+=spin*vec2(0.,-.021);
      }
    `;
    const boatMotion=`
      if(abs(uv.x-1.)<.1){
        vec2 hub=vec2(-.047,.062);
        transformed.xy=hub+spin*(position.xy-hub);
      }else if(uv.x>=2. && uv.x<3.){
        float wind=seconds*2.7-position.y*9.+position.x*5.;
        transformed.z+=.011*(uv.x-2.)*(sin(wind)+.38*sin(wind*2.3));
      }else if(uv.x>=4. && uv.x<5.1){
        float along=uv.x-4.;
        transformed.z+=.015*along*sin(6.7*along-seconds*5.2);
        transformed.y+=.004*along*sin(4.1*along-seconds*3.1);
      }
    `;
    shader.vertexShader='uniform float seconds,paddleAngle; varying float cabin;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float angle=${train?`-seconds*${radius*speed/.048}`:'paddleAngle'};
        mat2 spin=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        ${train?`
          if(uv.x>.5 && uv.x<7.5){
            float theta=-.123*(uv.x-1.);
            vec2 axis=vec2(cos(theta),-sin(theta));
            vec2 v=vec2(dot(objectNormal.xz,axis),objectNormal.y);
            vec2 turn=spin*v-v;
            objectNormal.xz+=axis*turn.x;
            objectNormal.y+=turn.y;
          }`:`if(abs(uv.x-1.)<.1) objectNormal.xy=spin*objectNormal.xy;`}
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        cabin=step(8.5,uv.x);
        ${train?trainMotion:boatMotion}
      `);
    shader.fragmentShader='uniform float nightLevel; varying float cabin;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float warm=cabin*smoothstep(.15,.63,nightLevel);
        totalEmissiveRadiance+=warm*vec3(1.16,.52,.14);
        diffuseColor.rgb*=1.-warm*.78;
      `);
  };
}
