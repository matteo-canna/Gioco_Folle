import * as T from 'three';
import type { Climate } from '../expedition';

export function weatherFor(id: string, round: number, mode: Climate) {
  if (mode !== 'auto') return mode;
  const storm = id === 'alpi' ? 'snow' : 'rain';
  return (['clear','clear',storm,'clear','fog','clear',storm,'clear'] as const)[Math.max(0, round-1)%8];
}

// Un solo buffer per tutta la precipitazione. Niente cambiamenti allo stato della partita.
export class Weather {
  mode: Climate = 'auto';
  private count = 580;
  private seeds = Float32Array.from({ length: this.count * 3 }, () => Math.random());
  private positions = new T.BufferAttribute(new Float32Array(this.count * 6), 3);
  private geometry = new T.BufferGeometry();
  private rain = new T.LineSegments(this.geometry, new T.LineBasicMaterial({ color:0xbadfff, transparent:true, depthWrite:false, opacity:0.46 }));
  private snow = new T.Points(this.geometry, new T.PointsMaterial({ size:0.041, transparent:true, depthWrite:false, opacity:0.85 }));
  private haze = new T.Color(0xc3d1db);
  private time = 0;
  private clock = {value:0};
  private amount = 0;
  constructor(scene: T.Scene, private board: string) {
    this.geometry.setAttribute('position', this.positions);
    this.rain.frustumCulled = this.snow.frustumCulled = false;
    this.rain.visible = this.snow.visible = false;
    if(board==='lago'){
      const drops=new T.BufferAttribute(new Float32Array(this.count*6),3);
      for(let i=0;i<drops.count;i++){
        const j=(i>>1)*3;
        drops.setXYZ(i,this.seeds[j],this.seeds[j+1],this.seeds[j+2]);
      }
      this.geometry.setAttribute('drop',drops);
      this.rain.material.onBeforeCompile=shader=>{
        shader.uniforms.rainTime=this.clock;
        shader.vertexShader='attribute vec3 drop; uniform float rainTime;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
          float yDrop=5.-mod(drop.y*5.+rainTime*7.,5.);
          vec3 transformed=vec3(drop.x*10.6-5.3-.16*yDrop,yDrop,drop.z*10.6-5.3);
          if(gl_VertexID%2==1) transformed.xy+=vec2(-.032,.2);
        `);
      };
    }
    scene.add(this.rain,this.snow);
  }
  update(dt: number, round: number, still: boolean, low: boolean, sky: T.Color, fog: T.FogExp2, sun: T.DirectionalLight, night: number) {
    const mode = weatherFor(this.board, round, this.mode);
    const rain = mode === 'rain', snow = mode === 'snow';
    const target = mode === 'fog' ? 1 : rain ? 0.62 : snow ? 0.38 : 0;
    this.amount += (target - this.amount) * (still ? 1 : 1 - Math.exp(-dt*2.7));
    fog.density = 0.0085 + this.amount * 0.022;
    sky.lerp(this.haze,this.amount*(0.66 - night * 0.53));
    fog.color.copy(sky);
    sun.intensity *= 1 - this.amount * 0.5;
    this.rain.visible = rain && !still;
    this.snow.visible = snow && !still;
    if (still || !(rain || snow)) return;
    this.time += dt;
    const count = low ? 170 : this.count;
    this.geometry.setDrawRange(0, count * (rain ? 2 : 1));
    if(rain && this.board==='lago'){this.clock.value=this.time%5;return;}
    for (let i=0; i<count; i++) {
      const u = this.seeds[3*i];
      const y = 5 - (this.seeds[3*i+1]*5 + this.time*(rain ? 7 : 0.67+u*0.42))%5;
      const x = u*10.6 - 5.3 + (rain ? -0.16*y : Math.sin(this.time + i)*0.27);
      const z = this.seeds[3*i+2]*10.6-5.3;
      this.positions.setXYZ(i*(rain ? 2 : 1),x,y,z);
      if (rain) this.positions.setXYZ(2*i+1,x-0.032,y+0.2,z);
    }
    this.positions.needsUpdate = true;
  }
  dispose() {
    this.geometry.dispose();
    this.rain.material.dispose();
    this.snow.material.dispose();
  }
}
