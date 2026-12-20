import { signature } from './gestures';
import * as THREE from 'three';
import type { Appearance } from '../../engine';
import { puppet } from './puppet';
import { motionReduced } from '../motion';

export type Pose = 'idle' | 'run' | 'walk' | 'jump' | 'cheer' | 'defeat' | 'sit' | 'hit' | 'collect' | 'build' | 'surprise';
export type Reaction = 'cheer' | 'hit' | 'collect' | 'build' | 'surprise';

// Un ciclo comune interpolato, mantenendo fase e tempo individuali.
const cycle=Float64Array.from({length:4097},(_,i)=>Math.sin(i*Math.PI/2048));
function poseWave(angle:number){
  const u=angle*(2048/Math.PI),i=Math.floor(u),j=i&4095;
  return cycle[j]+(cycle[j+1]-cycle[j])*(u-i);
}

let sharedContactShadow: THREE.CanvasTexture | null = null;
function contactShadowTex(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (sharedContactShadow) return sharedContactShadow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  g.addColorStop(0, 'rgba(10, 18, 14, 0.42)');
  g.addColorStop(0.55, 'rgba(10, 18, 14, 0.2)');
  g.addColorStop(1, 'rgba(10, 18, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedContactShadow = new THREE.CanvasTexture(c);
  return sharedContactShadow;
}

export interface Piece {
  readonly root: THREE.Group;
  readonly reacting: boolean;
  play(pose: Pose, fade?: number): void;
  setBase(pose: Pose, fade?: number, interrupt?: boolean): void;
  react(reaction: Reaction): void;
  lean?:number;
  five?:number;
  diceGaze?:number;
  anticipate?:boolean;
  reply?:boolean;
  celebration?:'district'|'hotel'|'winner';
  social?:boolean;
  intensity?: number;
  land(): void;
  update(dt: number,distant?:boolean,reduced?:boolean): void;
  dispose(): void;
}

// durata delle reazioni (secondi)
const REACTION_TIME: Record<Reaction, number> = { cheer: 1.8, hit: 0.6, surprise: 0.83, collect: 0.8, build: 0.8 };

class Figure implements Piece {
  readonly root = new THREE.Group();
  private model: ReturnType<typeof puppet>;
  private basePose: Pose = 'idle';
  private pose: Pose = 'idle';
  private poseTime = 0;
  private reactionUntil = 0;
  private time = 0;
  private landing = 1;
  private shadow?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;

  diceGaze?:number;
  lean=0;
  five=0;
  anticipate=false;
  reply=false;
  celebration?:'district'|'hotel'|'winner';
  social=false;
  intensity=1;
  constructor(look: Appearance, height: number,private lake=false) {
    this.model = puppet(look,lake);
    const body = new THREE.Group();
    body.scale.setScalar(height * 0.53);
    body.add(this.model.mesh);
    this.root.add(body);
    const r = height * 0.293;
    if (look.baseStyle !== 'none') {
      const finish = { minimal: 0xffdf83, marble: 0xe7fff9, walnut: 0x844022, coin: 0xffac20, carbon: 0x262b43 };
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r * 1.075, height * 0.1, 32),
        new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.33 }),
      );
      disc.position.y = height * 0.05;
      disc.receiveShadow = true;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.99, height * (look.baseStyle === 'coin' ? 0.033 : 0.021), 8, 32),
        new THREE.MeshStandardMaterial({ color: finish[look.baseStyle ?? 'minimal'], metalness: 0.36, roughness: 0.27 }),
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = body.position.y = height * 0.1;
      this.root.add(disc, rim);
    }
    const shadowTex = contactShadowTex();
    if (shadowTex) {
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(r * 1.35, 24),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.004;
      this.shadow = shadow;
      this.root.add(shadow);

    }
  }

  play(pose: Pose): void {
    if (pose === this.pose) return;
    this.pose = pose;
    this.poseTime = 0;
  }

  setBase(pose: Pose, _fade = 0.2, interrupt = false): void {
    this.basePose = pose;
    if (interrupt) this.reactionUntil = 0;
    if (this.time >= this.reactionUntil) this.play(pose);
  }

  react(reaction: Reaction): void {
    this.pose = reaction;
    this.poseTime = 0;
    this.reactionUntil = this.time + REACTION_TIME[reaction];
  }

  get reacting(): boolean {
    return this.time < this.reactionUntil;
  }

  land(): void {
    this.landing = 0;
  }

  private faceTime=0;
  update(dt: number,distant=false,reduced?:boolean): void {
    this.time += dt;
    this.poseTime += dt;
    const still = reduced??motionReduced();
    if (this.reactionUntil && (still || this.time >= this.reactionUntil)) {
      this.reactionUntil = 0;
      this.play(this.basePose);
    }
    const {root, chest, head, eyes, pupils, brows, smile, limbs, tempo, prop} = this.model;
    const t = still ? 0 : this.poseTime;
    const pose = this.pose;
    const speed = pose === 'run' ? 18 : pose === 'walk' ? 12 : 0;
    const style=this.lake ? THREE.MathUtils.clamp((tempo-1)*1.6,-.26,.46) : 0;
    const windup=this.anticipate && !still ? .12 : 0;
    const oscillate=this.lake?poseWave:Math.sin;
    const stride = oscillate(t * speed * tempo)*(1+style*.34);
    const bob = oscillate(t * 3 * tempo);
    const wave = oscillate(t * 9 * tempo);
    const surprised = pose === 'surprise';
    const hurt = pose === 'hit' || pose === 'defeat';
    const happy = pose === 'cheer' || pose === 'collect';
    const idleGesture=this.lake && !still && pose==='idle' && (t*tempo+tempo*4)%7<1.3;
    const strength=this.lake && !still ? this.intensity : 1;
    const hello=this.social && pose==='idle' && !still && (this.time+(this.reply?3:0))%4<1.3;
    const impatient=this.lake && !still && pose==='idle' && t>3 && t%5>3;
    const watch=impatient || idleGesture && !hello && Math.floor(t/7)%3===2;
    const parade=happy && !still && this.celebration;
    const bow=hello && this.reply ? .25*(1-bob) : 0;
    const stretch=!watch && idleGesture && !hello && Math.floor(t/7)%2===0;
    const yawn=!watch && idleGesture && !hello && !stretch;
    const flourish = !still && (idleGesture || happy || pose === 'build') ? signature(this.model.id,t*tempo) : null;
    const seated = pose === 'sit' || pose === 'defeat';
    const k = still ? 1 : 1 - Math.exp(-dt * (pose === 'defeat' ? 5 : speed ? 36 : 20));
    const mix = (a: number, b: number) => a + (b - a) * k;
    this.landing = Math.min(1, this.landing + dt / 0.32);
    const weight = still ? 0 : Math.sin(this.landing * Math.PI * 2) * (1 - this.landing);
    // Le mani seguono la torsione, i piedi restano sulla base durante la pausa.
    const gaze = this.diceGaze!==undefined && !still ? this.diceGaze : !still && pose === 'idle' ? Math.sin(t*tempo*1.35) ** 7 : 0;
    const settle = still ? 0 : weight;
    chest.scale.y = mix(chest.scale.y, 1 + (this.lake&&!still?.018*bob:0) - .085*settle + (happy && !still ? .035*bob : 0));
    chest.scale.x = mix(chest.scale.x, 1 + .045*settle);
    const lift = happy && !still ? Math.abs(Math.sin(t * tempo * 5)) * (pose === 'cheer' ? 0.37 : 0.15) : 0;
    root.position.y = mix(root.position.y, 0.68 - windup + lift*strength*(1+style*.35)*(parade==="winner"?1.24:1) - weight * 0.17 - (seated ? 0.26 : 0));
    if(this.lake){
      root.position.x=mix(root.position.x,still?0:speed?stride*.038:impatient?.062*Math.sin(t*7):bob*.024);
      this.model.locks.rotation.x=mix(this.model.locks.rotation.x,.16*weight+.06*stride);
      this.model.cheeks.scale.x=mix(this.model.cheeks.scale.x,happy?1.13:hurt?.86:1);
    }
    root.rotation.z = mix(root.rotation.z, this.lean || ( pose === 'hit' ? Math.sin(t * 36) * 0.31*strength*(1-style) : happy ? wave * 0.13 : stride * 0.06));
    chest.rotation.x = mix(chest.rotation.x, windup*2.7 || bow || (hurt ? 0.36 : pose === 'build' ? 0.25 + 0.18 * wave : speed * 0.009 + weight * 0.28));
    chest.rotation.y = mix(chest.rotation.y, stride * 0.22 + bob * 0.07 + gaze * .09 + (flourish?.[0] ?? 0));
    chest.position.y = 0.23 + bob * 0.017;
    head.rotation.x = mix(head.rotation.x, watch?.42:hurt ? 0.3 : happy || surprised ? -0.46 : -0.31 + 0.04 * bob);
    head.rotation.y = mix(head.rotation.y, this.diceGaze!==undefined && !still ? gaze*.63 : watch?-.48:speed ? stride*.07 : happy || surprised ? 0 : bob*.08 + gaze*.25);
    if(this.lake){
      this.model.cheeks.position.y=mix(this.model.cheeks.position.y,happy?.037:hurt?-.018:0);
      this.model.cap.position.y=mix(this.model.cap.position.y,.045*Math.abs(stride)+.062*weight);
      this.model.cap.rotation.z=.052*bob;
    }
    const cloth=still ? 1 : 1-Math.exp(-dt*8);
    const {fabric,scarf}=this.model;
    fabric.rotation.x += (.024*speed+.09*wave+.15*weight-fabric.rotation.x)*cloth;
    scarf.rotation.z += (.22*stride+.08*wave+(this.lake?.11*bob:0)-scarf.rotation.z)*cloth;
    scarf.rotation.x += (-.017*speed-.12*weight-scarf.rotation.x)*cloth;
    head.rotation.z = mix(head.rotation.z, happy ? wave * 0.13 : pose === 'idle' ? 0.07 * bob : 0);
    // Le palpebre si chiudono più rapidamente di quanto si riaprano.
    const blink = (this.time * tempo + 1) % 3.7;
    const aperture = still || surprised ? 1 : Math.min(1, Math.abs(blink-.055)/(blink < .055 ? .055 : .105));
    eyes.scale.y = (.09+.91*aperture) * (hurt ? .64 : surprised ? 1.16 : happy ? .86 : 1);
    // Per le pedine lontane in attesa, aggiorna i dettagli sotto il pixel
    // con il tempo accumulato. Palpebre, corpo e reazioni restano a ogni frame.
    this.faceTime+=dt;
    if(!distant || pose!=='idle' || this.faceTime>=1/30){
      const blend=distant?1-Math.exp(-20*this.faceTime):k;
      const faceMix=(a:number,b:number)=>a+(b-a)*blend;
      this.faceTime=0;
      pupils.position.x = faceMix(pupils.position.x, .031*gaze);
      pupils.position.y = faceMix(pupils.position.y, this.diceGaze!==undefined && !still ? -.022 : hurt ? -.022 : happy ? .018 : pose==='build' ? -.025 : 0);
      pupils.scale.y = faceMix(pupils.scale.y, surprised ? .78 : 1);
      const accent = still ? 0 : Math.exp(-7*t)*Math.sin(15*t);
      for(let i=0;i<2;i++){
        const brow=brows[i], side=i===0?-1:1;
        const raise=surprised ? .059 : hurt ? .006 : happy ? .028 : .019*side*gaze;
        brow.position.y=faceMix(brow.position.y,.161+raise+.025*accent*strength);
        brow.rotation.z=faceMix(brow.rotation.z,side*(hurt ? -.42 : pose==='build' ? .44 : surprised ? .12 : .08*gaze));
      }
      smile.scale.x = faceMix(smile.scale.x, surprised ? .59 : happy ? 1.23 : hurt ? .74 : 1);
      smile.scale.y = faceMix(smile.scale.y, yawn ? 2 : surprised ? 1.62 : happy ? 1.34+.16*accent : hurt ? .48 : 1);
      smile.rotation.z = hurt ? Math.PI : 0;
    }
    for (const {thigh, calf, arm, elbow, hand, s} of limbs) {
      const swing = stride * s * (pose === 'run' ? 0.93 : 0.61);
      const raised = stretch || surprised || happy || pose === 'jump';
      const holding = s === 1;
      // Le professioni reagiscono con il loro oggetto: lo mostrano, lo fanno
      // oscillare o portano la mano alla visiera durante il saluto.
      const salute = (prop === 'badge' || prop === 'wheel' || prop === 'hose') && happy;
      const present = ['cake','camera','lens','brick','pan','letter','scroll'].includes(prop);
      const show = holding && (pose === 'build' || pose === 'collect' || (present && happy));
      const gesture = prop === 'wand' || prop === 'flag' || prop === 'cup' ? 0.36 : 0.12;
      thigh.rotation.x = mix(thigh.rotation.x, seated ? -1.42 : raised ? -0.49 + s * 0.28 : swing - weight * 0.24);
      calf.rotation.x = mix(calf.rotation.x, seated ? 1.24 : raised ? 0.72 : Math.max(0, swing) * 0.88 + weight * 0.53);
      arm.rotation.x = mix(arm.rotation.x, this.five && s<0 ? -2.32*this.five : watch && s<0 ? -1.32 : parade==="hotel"?-1.6:hello && s<0 ? -1.53 : yawn && s<0 ? -1.17 : show ? -1.32 + wave * (present ? 0.22 : 0.59) : hurt ? -0.83 : -swing * 0.87);
      arm.rotation.z = mix(arm.rotation.z, this.five && s<0 ? -.38 : this.lake && Math.abs(weight)>.04 ? s*(.35+Math.abs(weight)*1.4) : parade==="district"?s*(1.4+.55*wave):(!holding && flourish ? s*flourish[1] : 0) + s * (hello && s<0 ? 1.28+.5*wave : salute && !holding ? 1.54 : raised && !show ? 2.26 + wave * 0.33 : 0.21 + (holding ? gesture : 0.03 * bob)));
      elbow.rotation.x = mix(elbow.rotation.x, watch && s<0 ? -1.48 : salute && !holding ? -1.82 : holding ? -0.72 + bob * gesture + (flourish?.[2] ?? 0) : pose === 'run' ? -1.05 : -0.27);
      const plant=speed?Math.max(0,-s*Math.cos(t*speed*tempo)):0;
      calf.rotation.z=mix(calf.rotation.z,-root.rotation.z*plant);
      thigh.rotation.z=mix(thigh.rotation.z,s*.035*plant);
      hand.rotation.z=mix(hand.rotation.z,holding?(flourish?.[3] ?? 0)+(show?-.21:0)+wave*(raised?gesture:.05):0);
      hand.rotation.y = holding && prop === 'parasol' ? t * 1.6 : 0;
      hand.rotation.x = mix(hand.rotation.x,holding && (prop === 'pan' || prop === 'wand') && happy ? wave * 0.58 : show ? -.23 : 0);
    }
    if (this.shadow) {
      const y = this.root.parent?.position.y ?? 0;
      this.shadow.position.y = 0.006 - y;
      this.shadow.material.opacity = Math.max(0, 1 - y * 1.8);
      this.shadow.scale.setScalar(1 + y * 0.7);
    }
  }

  dispose(): void {
    this.model.mesh.customDepthMaterial?.dispose();
    this.model.mesh.skeleton.dispose();
    this.root.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.geometry.dispose();
        m.material.dispose();
      }
    });
  }
}

export function createCharacter(look: Appearance, height: number,lake=false): Piece {
  return new Figure(look, height,lake);
}
