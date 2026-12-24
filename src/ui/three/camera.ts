import {lakePrefs} from '../lakePrefs';
import * as THREE from 'three';
import { turnTowards } from './layout';

export type CameraMode = 'follow' | 'overview';
export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 1.8;

export type Shot = { kind: 'intro' | 'purchase' | 'build' | 'victory' | 'auction' | 'duel' | 'portrait' | 'card' | 'jail' | 'exit'; lake?: boolean; progress: number };

export class CameraRig {
  lakeTracking=false;
  cinema = false;
  private pan = 0;
  yaw = 0;
  zoom = 1;
  private target = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private orbit = 0;
  private elevation = 1.04;
  private distance = 18;
  private freeWidth = 1;
  private freeHeight = 1;
  private initialized = false;
  // Spostamento verticale del quadro: segue con calma il pannello del telefono che si apre e si chiude.
  private view = { w: 0, h: 0, x: 0, y: 0, aim: 0 };
  settled = false;

  constructor(private camera: THREE.PerspectiveCamera, private spread = 1) {}

  update(dt: number, token: THREE.Object3D | null, reduceMotion: boolean, dice = false, shot?: Shot, travelling = false): void {
    const p = token?.position;
    const kind = shot?.kind;
    const phase = shot?.progress ?? 0;
    // Allarga il campo durante i salti senza prendere il controllo della vista manuale.
    const tracking = travelling && p && !kind && !dice && !reduceMotion && !this.moved;
    const fly = shot?.lake && kind==='intro' ? 1-THREE.MathUtils.smoothstep(phase,0,1) : 0;
    const reveal = shot?.lake && kind==='victory' ? THREE.MathUtils.smoothstep(phase,.56,.98) : 0;
    const sweep = kind === 'intro' ? shot?.lake ? -.42*Math.sin(phase*Math.PI) : -.36*(1-phase) : kind === 'victory' ? shot?.lake ? .94*Math.sin(phase*Math.PI*1.5) : 0.44 * Math.sin(phase*Math.PI*2) : 0;
    if (this.cinema && !reduceMotion && !this.moved) this.pan = (this.pan + dt * 0.075) % (2*Math.PI);
    const wide=this.lakeTracking && !this.cinema && !kind && !dice && !travelling && (!this.moved || !p || Math.abs(this.yaw)<.001);
    // Sul Lago la panoramica segue un arco lungo la diagonale. La camera
    // scende verso il viadotto mentre si avvicina, poi riapre sul paesaggio.
    const scenic=this.lakeTracking && this.cinema;
    const pass=scenic ? .5-.5*Math.cos(this.pan*4) : 0;
    const bearing = scenic ? Math.PI/4+this.pan-Math.sin(this.pan)-.42*Math.sin(this.pan*3) : wide ? Math.PI/4 : this.cinema ? this.pan + 0.42 : (p ? Math.atan2(p.x, p.z) : 0) + sweep;
    const elevation = fly ? .69-.17*fly-.17*Math.sin(phase*Math.PI) : scenic ? .54-.18*pass : wide ? .565 : this.cinema ? 0.57 + 0.09*Math.cos(this.pan*2) : !p ? 1.06-.65*fly : dice ? 0.98 : kind==='exit' ? .34+.48*phase : kind==='jail' ? .43 : tracking ? (this.lakeTracking?.52:.82) : kind === 'victory' ? 0.36+.66*reveal : kind === 'build' ? 0.53 : 0.69;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    if(this.lakeTracking && !this.moved)dt*=.45+.55*lakePrefs.camera/100;
    const k = reduceMotion || !this.initialized ? 1 : 1 - Math.exp(-dt * (dice ? 8.5 : kind ? 4.7 : 5.8));
    const orbitEase=this.lakeTracking && !reduceMotion && this.initialized ? Math.min(k,dt*1.35) : k;
    this.orbit = turnTowards(this.orbit, bearing + this.yaw, orbitEase);
    const sin = Math.sin(this.orbit), cos = Math.cos(this.orbit);
    let distance: number;
    if (this.cinema) {
      if(scenic){
        const shift=1.85-.92*pass;
        this.target.set(sin*shift,.34+.34*pass,cos*shift);
        distance=this.spread*Math.max(16.6-4.25*pass,(22-5*pass)/this.camera.aspect);
      }else{
        this.target.set(0,0.27,0);
        distance = this.spread * (9.1 + 1.15*Math.sin(this.pan*2) + Math.max(0,1-this.camera.aspect)*4);
      }
    } else if(wide){
      distance=this.spread*Math.max(17.5,20.8/(this.camera.aspect*this.freeWidth));
      this.target.set(1.55,0,1.55);
    } else if (p) {
      const focus = dice || kind ? 1 : 0.86;
      this.target.set(p.x * focus, dice ? 0.42 : kind === 'victory' ? 0.45 : 0.22, p.z * focus);
      if (dice) distance = 3.68;
      else if(kind==='exit') distance=3.1+phase*2;
      else if(kind==='jail') distance=3.3;
      else if(kind==='card') distance=4.3;
      else if(kind==='portrait') distance=2.85;
      else if (kind==='duel') distance=9.4;
      else if (kind==='auction') distance=5.2;
      else if (kind) distance = kind === 'victory' ? 2.85 : kind === 'purchase' ? 4.4 : 3.6;
      else distance = tracking ? (this.lakeTracking?5.25:6.65) : 5.7;
      if (this.camera.aspect * this.freeWidth < 0.65) distance += 0.42;
    } else {
      const half = 5.5 * this.spread + 1.09;
      const extent = half * (Math.abs(sin) + Math.abs(cos));
      const horizontal = tan * this.camera.aspect * this.freeWidth * 0.97;
      const vertical = tan * this.freeHeight * 0.95;
      const depth = extent * Math.cos(elevation);
      distance = Math.max(extent / horizontal + depth, extent * Math.sin(elevation) / vertical + 0.6);
      const shift = extent * depth / distance;
      this.target.set(sin * shift, 0, cos * shift);
    }
    if(!this.cinema && fly){
      this.target.multiplyScalar(1-fly);
      this.target.y+=fly*.46;
      this.target.x+=1.55*sin*fly;
      this.target.z+=1.55*cos*fly;
      distance=THREE.MathUtils.lerp(5.4,Math.max(17,21/this.camera.aspect),fly);
    }
    if(!this.cinema && reveal){
      this.target.multiplyScalar(1-reveal);
      distance=THREE.MathUtils.lerp(distance,19*this.spread/Math.min(1,this.camera.aspect),reveal);
    }
    if(this.lakeTracking && !reduceMotion && (kind==='purchase'||kind==='build'))
      distance*=1-.14*Math.sin(Math.PI*phase)**2;
    distance *= this.zoom;
    this.lookAt.lerp(this.target, k);
    this.distance += (distance - this.distance) * k;
    this.elevation += (elevation - this.elevation) * k;
    const radius = this.distance * Math.cos(this.elevation);
    this.camera.position.set(radius * sin, this.distance * Math.sin(this.elevation), radius * cos).add(this.lookAt);
    this.camera.lookAt(this.lookAt);
    if (this.view.y !== this.view.aim) {
      const gap = this.view.aim - this.view.y;
      this.view.y = Math.abs(gap) < .5 ? this.view.aim : this.view.y + gap * k;
      this.applyView();
    }
    this.initialized = true;
    this.settled = this.view.y === this.view.aim && this.lookAt.distanceToSquared(this.target) < 1e-5 &&
      Math.abs(distance - this.distance) < 0.004 && Math.abs(Math.sin((this.orbit - bearing - this.yaw) / 2)) < 0.0004;
  }

  rotate(delta: number): void {
    this.yaw = Math.atan2(Math.sin(this.yaw + delta), Math.cos(this.yaw + delta));
  }

  zoomBy(factor: number): void {
    this.zoom = THREE.MathUtils.clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  }

  get moved(): boolean {
    return Math.abs(this.yaw) > 1e-3 || Math.abs(this.zoom - 1) > 1e-3;
  }

  reset(): void {
    this.yaw = 0;
    this.zoom = 1;
  }

  resize(w: number, h: number, left = 0, right = 0, bottom = 0, top = 0): void {
    this.freeWidth = Math.max(0.25, 1 - (left + right) / w);
    this.freeHeight = Math.max(0.4, 1 - (bottom + top) / h);
    this.camera.fov = w / h < 0.8 ? 55 : 42;
    const jump = !this.initialized || w !== this.view.w || h !== this.view.h;
    const aim = (bottom - top) / 2;
    this.view = { w, h, x: (right - left) / 2, y: jump ? aim : this.view.y, aim };
    this.applyView();
  }

  private applyView(): void {
    const { w, h, x, y } = this.view;
    this.camera.setViewOffset(w, h, x, y, w, h);
  }
}
