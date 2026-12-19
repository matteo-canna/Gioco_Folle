import * as T from 'three';

// Il vento si calcola per vertice anche dopo aver raggruppato tutte le chiome.
export function foliage(material: T.Material, clock: T.IUniform<number>, id: string, tint?:T.IUniform<T.Color>) {
  const mat = material.clone();
  mat.onBeforeCompile = shader => {
    if(id==='lago' && tint){
      shader.uniforms.leafTone=tint;
      shader.fragmentShader='uniform vec3 leafTone;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,leafTone,.42);');
    }
    shader.uniforms.windTime = clock;
    shader.uniforms.bend = {value:id==='venti' ? .028 : id==='alpi' ? .011 : .019};
    shader.vertexShader = 'uniform float windTime, bend;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float front = position.x*1.8 + position.z*.92;
      float gust = sin(windTime*1.7 + front)*(.72+.28*sin(windTime*.75-front));
      float flutter = sin(windTime*4.3 + position.y*17. + front*2.);
      transformed.xz += bend*vec2(gust+.25*flutter,.48*gust-.11*flutter);
    `);
  };
  return mat;
}

// La mappa dei bassifondi contiene la distanza dalla riva. La luce riflessa dipende
// dalla normale increspata e dalla direzione dello sguardo, senza un secondo render.
export function waves(material: T.MeshStandardMaterial, clock: T.IUniform<number>) {
  material.onBeforeCompile = shader => {
    shader.uniforms.waterTime = clock;
    shader.vertexShader = 'uniform float waterTime; varying vec2 lake;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      lake = position.xz;
      transformed.y += 0.006*sin(lake.x*12.0+waterTime*1.6)*cos(lake.y*9.0-waterTime*1.3);
    `);
    shader.fragmentShader = 'uniform float waterTime; varying vec2 lake;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 r = reflect(-normalize(vViewPosition), normal);
      float glitter = pow(max(dot(r, normalize(vec3(0.33,0.59,0.75))),0.0),52.0);
      float fresnel = pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);
      float ripple = sin(lake.y*47.0 + waterTime*2.3 + sin(lake.x*17.0-waterTime));
      vec3 depthColor = texture2D(map, vMapUv).rgb;
      float shore = smoothstep(0.17,0.68,depthColor.r);
      float shallows = smoothstep(0.4,0.89,depthColor.g);
      float bands = sin(depthColor.g*53.0-waterTime*1.7+ripple*0.42);
      outgoingLight *= mix(vec3(0.58,0.77,0.92),vec3(0.83,1.14,1.02),shallows);
      outgoingLight += vec3(0.36,0.72,0.78)*diffuseColor.g*shallows*smoothstep(0.87,1.0,bands);
      float breaker=sin(shore*9.4-waterTime*1.76+ripple*.42);
      float foam = shore*smoothstep(-0.74,0.86,breaker*.58+ripple*.53+sin(lake.x*31.0)*0.32);
      float light = clamp(diffuseColor.g*1.75,0.18,1.0);
      outgoingLight += vec3(0.65,0.9,1.0)*light*(foam*0.9 + glitter*0.54 + fresnel*0.4);
      #include <opaque_fragment>
    `);
  };
}
