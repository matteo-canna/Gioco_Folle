import * as THREE from 'three';
import type { Appearance } from '../../engine';

export type Pose = 'idle' | 'run' | 'walk' | 'jump' | 'cheer' | 'defeat' | 'sit' | 'hit' | 'collect' | 'build' | 'surprise';
export type Reaction = 'cheer' | 'hit' | 'collect' | 'build' | 'surprise';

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

// Base, ombra, tempi e reazioni: la parte comune a tutte le pedine.
export abstract class PieceStage implements Piece {
  readonly root = new THREE.Group();
  protected basePose: Pose = 'idle';
  protected pose: Pose = 'idle';
  protected poseTime = 0;
  private reactionUntil = 0;
  protected time = 0;
  protected landing = 1;
  private shadow?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;

  diceGaze?:number;
  lean=0;
  five=0;
  anticipate=false;
  reply=false;
  celebration?:'district'|'hotel'|'winner';
  social=false;
  intensity=1;
  protected constructor(private figure: THREE.SkinnedMesh, look: Appearance, height: number) {
    const body = new THREE.Group();
    body.scale.setScalar(height * 0.53);
    body.add(this.figure);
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

  // Fa scorrere il tempo e chiude la reazione finita. Restituisce true se il movimento è ridotto.
  protected advance(dt:number,still:boolean):boolean {
    this.time += dt;
    this.poseTime += dt;
    if (this.reactionUntil && (still || this.time >= this.reactionUntil)) {
      this.reactionUntil = 0;
      this.play(this.basePose);
    }
    this.landing = Math.min(1, this.landing + dt / 0.32);
    return still;
  }

  // L'ombra resta a terra mentre la pedina salta.
  protected ground():void {
    if (this.shadow) {
      const y = this.root.parent?.position.y ?? 0;
      this.shadow.position.y = 0.006 - y;
      this.shadow.material.opacity = Math.max(0, 1 - y * 1.8);
      this.shadow.scale.setScalar(1 + y * 0.7);
    }
  }

  abstract update(dt:number,distant?:boolean,reduced?:boolean):void;

  dispose(): void {
    this.figure.customDepthMaterial?.dispose();
    this.figure.skeleton.dispose();
    this.root.traverse((m) => {
      if (m instanceof THREE.Mesh) {
        m.geometry.dispose();
        m.material.dispose();
      }
    });
  }
}
