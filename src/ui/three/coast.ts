import { islands } from './islands';
import * as THREE from 'three';
import { waterNormals } from './diorama';

export class Coast {
  private uniforms = {
    waves: { value: waterNormals() },
    time: { value: 0 },
    night: { value: 0 },
    halfSpan: { value: 0 },
    deep: { value: new THREE.Color() },
    shelf: { value: new THREE.Color() },
    cloth: { value: new THREE.Color() },
    wind: { value: 1 },
  };

  constructor(scene: THREE.Scene, span: number, boardId: string) {
    const scenic = ['alpi','lago','venti'].includes(boardId);
    if (scenic && boardId!=='lago') scene.add(islands(boardId,span));
    this.uniforms.halfSpan.value = span / 2;
    this.uniforms.deep.value.setHex(boardId === 'alpi' ? 0x153654 : 0x083b53);
    this.uniforms.shelf.value.setHex(boardId === 'alpi' ? 0x6da8bc : boardId === 'venti' ? 0x23d6b3 : 0x209caa);
    this.uniforms.cloth.value.setHex(boardId === 'alpi' ? 0xbc2443 : boardId === 'venti' ? 0xf14728 : 0xe12c22);
    this.uniforms.wind.value = boardId === 'venti' ? 1.3 : boardId === 'alpi' ? .76 : .48;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      defines: scenic ? { SCENIC: 1, ...(boardId==='lago'?{LAGO:1}:{}) } : {},
      vertexShader: `
        varying vec2 uvSea;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.);
          uvSea = p.xz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D waves;
        uniform float time, night, halfSpan;
        uniform vec3 deep, shelf, cloth;
        uniform float wind;
        varying vec2 uvSea;
        void main() {
          vec2 p = uvSea;
          // Un solo piano per il bacino, il filetto di ottone e il feltro.
          vec2 q = abs(p) - halfSpan + .22;
          float d = length(max(q,0.)) + min(max(q.x,q.y),0.) - .22;
          float aa = max(fwidth(d), .002);
          float t = time * wind;
          vec3 sea;
          vec2 dx = dFdx(p), dy = dFdy(p);
          #ifdef SCENIC
            vec2 ripple = texture2D(waves,p*.19+vec2(.013,-.009)*t).xy-.5;
            float depth = smoothstep(.3,5.6,d+.48*ripple.x);
            sea = mix(shelf, deep, .16 + .84*depth);
            float light = smoothstep(.32,.54,ripple.y+.42*ripple.x);
            sea *= (.76+.34*ripple.x+.16*ripple.y)*(.24+.76*smoothstep(-.03,.82,d));
            sea += vec3(.52,.84,.93)*light*(1.-.86*depth);
            float line = abs(d-.21-.06*ripple.x);
            sea += vec3(.27,.58,.65)*(1.-smoothstep(.008,.04+aa,line));
            sea *= 1.-.48*smoothstep(3.,11.,d);
          #else
          if (d > .84) {
            // Le fibre restano ferme quando il vento muove il diorama.
            vec2 nap = textureGrad(waves, p * .72, dx * .72, dy * .72).xy - .5;
            float shade = 1. - .46 * smoothstep(1., 8., d);
            // Retino del tavolo, attenuato in lontananza per evitare sfarfallii.
            float grid = length(fract(p * 4.) - .5);
            float dotInk = (1. - smoothstep(.08,.15,grid)) * (1. - smoothstep(.016,.06,aa));
            sea = cloth * shade * (1. + .12 * nap.x + .09 * nap.y - .22 * dotInk);
          } else {
            vec2 w = textureGrad(waves, p * .16 + vec2(.015, -.018) * t, dx * .16, dy * .16).xy - .5;
            vec2 b = textureGrad(waves, p * vec2(.39,.63) - t * .019 + .07*w, dx * vec2(.39,.63), dy * vec2(.39,.63)).xy - .5;
            float swell = w.x + b.y;
            float depth = smoothstep(.1, 4.8, d + swell * 1.1);
            sea = mix(shelf, deep, .2 + .8 * depth);
            float contour = d + .09 * swell + .018 * sin(t*2. + p.x*5.);
            float foam = 1. - smoothstep(.015,.06,abs(contour-.12));
            float surf = 1. - smoothstep(.005,.03,abs(contour-.24-.035*sin(t*2.)));
            sea *= (.8 + .46*swell) * smoothstep(-.08,.64,d);
            sea += vec3(.32,.68,.78) * (foam*.58 + surf*.33) * (.54 + b.x);
            sea += vec3(.76,.97,1.) * smoothstep(.43,.64,w.y + b.x) * (.8-.65*depth);
            sea *= 1. - .8 * smoothstep(.5,.84,d);
          }
          // Il bordo è filtrato in funzione dello zoom, anche a incidenza radente.
          float rim = 1. - smoothstep(.035, .035 + aa, abs(d - .84));
          float rule = 1. - smoothstep(0., aa + .012, abs(d - .98));
          vec3 brass = mix(vec3(.26,.115,.033), vec3(.93,.68,.28),
            smoothstep(.8, .88, d) * (.8 + .2 * sin(p.x + p.y)));
          sea = mix(sea, brass, max(rim, rule * .7) * min(1., .09 / aa));
          #endif
          sea *= mix(vec3(1.), vec3(.12,.19,.36), night);
          #ifdef LAGO
            float streak=1.-smoothstep(.0,1.9,abs(p.x+.27*p.y+1.6*ripple.x));
            sea+=vec3(.55,.74,.98)*night*streak*smoothstep(.04,.31,ripple.y)*.65;
          #endif
          gl_FragColor = vec4(sea,1.);
          #include <colorspace_fragment>
        }`,
    }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.5;
    if(boardId!=='lago')scene.add(sea);else {sea.geometry.dispose();sea.material.dispose();}
  }

  update(dt: number, night: number): void {
    this.uniforms.time.value += dt;
    this.uniforms.night.value = night;
  }
}
