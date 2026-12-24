import * as T from 'three';
import type { Appearance } from '../../../engine';
import { motionReduced } from '../../motion';
import { PieceStage } from '../pieceStage';
import { lerp, move, push, type CastDef, type Frame } from './act';
import { reach } from './limb';
import type { Body } from './body';

const clamp = (v: number, most: number) => T.MathUtils.clamp(v, -most, most);

// Anima un personaggio rifatto. Ogni posa scrive un fotogramma obiettivo, che si raggiunge con
// uno smorzamento; poi braccia e gambe si piegano per arrivarci e i piedi restano appoggiati.
export class Performer extends PieceStage {
  private now: Frame;
  private channels: number[][];
  private drag = new T.Vector3();
  private inverse = new T.Matrix4();
  private spin = new T.Quaternion();
  private foot = new T.Vector3();
  private walkPhase = 0;
  private mouthZ = 0;
  private grips = [new T.Quaternion(), new T.Quaternion()];
  private level = new T.Quaternion();
  private euler = new T.Euler();

  private constructor(private def: CastDef, private body: Body, look: Appearance, height: number) {
    super(body.finish(), look, height);
    this.mouthZ = body.laugh.position.z;
    this.now = this.rest();
    this.channels = this.flat(this.now);
    // La presa si misura nella posa di scena, con i polsi liberi.
    this.solve({ ...this.now, grip: [0, 0] });
    body.arms.forEach(({ arm, elbow, hand }, i) => this.grips[i].copy(arm.quaternion).multiply(elbow.quaternion).multiply(hand.quaternion));
  }

  static create(def: CastDef, look: Appearance, height: number) {
    return new Performer(def, def.sculpt(look, height < .9 ? .68 : 1), look, height);
  }

  private flat(f: Frame) {
    return [f.hips, f.turn, f.chest, f.head, ...f.hands, ...f.poles, ...f.wrists, ...f.feet, f.grip, f.prop, f.face];
  }

  // Posa di scena
  private rest(): Frame {
    const { stance: s, b } = this.body, lean = s.lean ?? 0, hips = s.hips ?? [0, 0, 0];
    const wrists = s.wrists ?? [[0, 0, 0], [0, 0, 0]];
    return {
      // Il peso sta su una gamba: bacino e spalle si inclinano in versi opposti.
      hips: [hips[0] + .02, hips[1] - .012, hips[2]], turn: [lean * .35, -.05, -.035], chest: [lean * .65, .1, .055], head: [-lean * .8 - .1, -.03, -.03],
      hands: s.hands.map((h) => [...h]), poles: s.poles.map((p) => [...p]), wrists: wrists.map((w) => [...w]),
      feet: (s.feet ?? [[-b.legs - .035, 0, .05], [b.legs + .015, 0, -.02]]).map((q) => [q[0], q[1], q[2], 0]),
      grip: [...(this.def.grip ?? [0, 0])], prop: [0, 0, 0],
      face: [this.def.mood?.smile ?? 1, this.def.mood?.open ?? 0, 0, this.def.mood?.frown ?? 0, 1, 0, 0, this.def.mood?.joy ?? 0],
    };
  }

  update(dt: number, distant = false, reduced?: boolean): void {
    const { def, body } = this;
    const still = this.advance(dt, reduced ?? motionReduced());
    const f = this.rest(), pose = this.pose, tempo = def.tempo;
    const t = still ? 0 : this.poseTime, live = still ? 0 : 1, power = Math.min(1.35, this.intensity);
    const breath = Math.sin(this.time * 2.4 * tempo) * live;
    const weight = still ? 0 : Math.sin(this.landing * Math.PI * 2) * (1 - this.landing);
    const free = def.free, side = free ? 1 : -1, [sx, sy] = body.b.shoulder;
    // Chi ride a occhi stretti ogni tanto li apre; con le altre pose l'espressione cambia davvero.
    if (f.face[7] && (still || pose !== 'idle' && pose !== 'walk' && pose !== 'run' || (this.time * tempo) % 6 > 3.6)) f.face[7] = 0;
    const travel = pose === 'run' || pose === 'walk';

    push(f.chest, [-.012 * breath, 0, 0]);
    f.hands.forEach((h) => { h[1] += .006 * breath; });

    if (travel) {
      const g = def.gait, fast = pose === 'run' ? 1.32 : 1;
      this.walkPhase += dt * 11.5 * g.beat * fast * live;
      const p = this.walkPhase;
      f.hips[1] += -g.crouch + g.bounce * Math.abs(Math.sin(p + .5));
      f.hips[0] += g.sway * Math.sin(p);
      push(f.turn, [g.lean * .4 * fast, .12 * Math.cos(p), 0]);
      push(f.chest, [g.lean * .6 * fast, -.2 * Math.cos(p), 0]);
      push(f.head, [-g.lean * .85 * fast, .08 * Math.cos(p), 0]);
      f.feet.forEach((q, i) => {
        // Mezzo giro appoggiato, mezzo in aria; il tallone si stacca prima.
        const a = p + i * Math.PI, up = Math.max(0, -Math.sin(a));
        q[0] = (i ? 1 : -1) * g.width; q[1] = g.lift * up; q[2] = g.stride * fast * Math.cos(a);
        q[3] = .55 * up * Math.max(0, -Math.cos(a)) - .4 * up * Math.max(0, Math.cos(a));
      });
      f.hands.forEach((h, i) => { h[2] += g.swing * -Math.cos(p + i * Math.PI); });
      def.walk(f, p);
    } else if (pose === 'jump') {
      f.hips[1] += .12; f.feet.forEach((q, i) => { q[1] += .3; q[2] += i ? .1 : -.14; q[3] = .5; });
      f.grip[free] = 1; f.hands[free] = [side * (sx + .24), sy + .26, .14]; f.poles[free] = [side, -.3, -.2];
      f.face[1] = .8; f.face[2] = .04;
    } else if (pose === 'sit' || pose === 'defeat') {
      // Seduto sulla base, ginocchia raccolte
      const sulk = pose === 'defeat';
      f.hips[1] = -body.b.hip + .2; f.hips[2] = -.16;
      f.turn = [-.12, 0, 0]; f.chest = [sulk ? .34 : .2, 0, 0]; f.head = [sulk ? -.02 : -.1 + .05 * breath, live * .35 * Math.sin(this.time * .7 * tempo), .05 * breath];
      f.feet.forEach((q, i) => { q[0] = (i ? 1 : -1) * (body.b.legs + .05); q[1] = 0; q[2] = .34; q[3] = -.1; });
      f.hands[free] = [side * .15, sy - .22, .35]; f.poles[free] = [side, -.6, 0];
      f.face[0] = sulk ? -1 : -.35; f.face[1] = 0; f.face[2] = .02; f.face[3] = -.5; f.face[4] = sulk ? .6 : .82; f.face[6] = -.014;
    } else if (pose === 'hit') {
      const shake = Math.sin(t * 34) * Math.exp(-3 * t) * live;
      push(f.chest, [.32 * power, .2 * shake, 0]); push(f.turn, [0, 0, .12 * shake * power]); push(f.head, [-.24, .3 * shake, 0]);
      f.hips[1] -= .06; push(f.hands[free], [-side * .1, .12, .1]);
      f.face[0] = -1; f.face[1] = .15; f.face[2] = .012; f.face[3] = -.7; f.face[4] = .55;
    } else if (pose === 'surprise') {
      f.hips[1] += .05 * Math.max(0, Math.sin(t * 9)) * live; push(f.head, [-.16, 0, 0]);
      f.face[0] = .5; f.face[1] = 1; f.face[3] = -.2; f.face[2] = .05; f.face[4] = 1.2;
    } else if (pose === 'build') {
      f.face[1] *= .4; f.face[3] = .45; f.face[4] = .85; f.face[6] = -.016;
    } else if (pose === 'cheer' || pose === 'collect') {
      f.face[0] = 1.25; f.face[1] = pose === 'cheer' ? 1 : .55; f.face[2] = .03; f.face[4] = .85; if (pose === 'cheer') f.face[7] = 1; f.face[3] = 0;
    } else if (!still) this.wait(f, t, breath);

    if (!travel) {
      if (def.acts[pose]) def.acts[pose]!(f, t, power * live);
      if (pose === 'cheer' && live && this.celebration === 'winner') {
        const h = Math.abs(Math.sin(t * 5.2));
        f.hips[1] += .1 * h; f.feet.forEach((q) => { q[1] += .1 * h; }); f.turn[1] += .35 * Math.sin(t * 2.6);
      }
    }
    if (this.anticipate && live) { f.hips[1] -= .07; push(f.chest, [.16, 0, 0]); push(f.head, [-.1, 0, 0]); }
    if (this.diceGaze !== undefined && live) { f.head[1] = .55 * this.diceGaze; f.head[0] += .1; f.face[5] = .02 * this.diceGaze; f.face[6] = -.014; f.face[2] = .02; }
    // L'ombrello resta dritto e lontano dal viso, qualunque gesto stia facendo.
    if (body.umbrella) {
      const [x, y, z] = body.stance.hands[0], h = f.hands[0];
      f.hands[0] = [x + clamp(h[0] - x, .06), y + clamp(h[1] - y, .1), z + clamp(h[2] - z, .06)];
      f.poles[0] = [...body.stance.poles[0]]; f.wrists[0] = [0, 0, 0]; f.grip[0] = 1;
    }
    if (this.five && live) {
      const k = Math.min(1, this.five * 1.4);
      move(f.hands[free], [side * .16, sy + .28, .4], k); move(f.poles[free], [side, -.5, 0], k); f.face[1] = Math.max(f.face[1], .8 * k);
    }
    if (this.lean) f.turn[2] += this.lean;
    f.hips[1] -= .13 * weight; push(f.chest, [.16 * weight, 0, 0]); push(f.head, [-.1 * weight, 0, 0]);

    const rate = travel ? 34 : pose === 'defeat' ? 6 : pose === 'sit' ? 9 : pose === 'idle' ? 11 : 21;
    const k = still ? 1 : 1 - Math.exp(-dt * rate), goals = this.flat(f);
    this.channels.forEach((c, i) => { for (let j = 0; j < c.length; j++) c[j] = lerp(c[j], goals[i][j], k); });
    this.solve(this.now);
    if (!distant || pose !== 'idle') this.expression(this.now.face, still);
    this.follow(dt, still, travel ? Math.sin(this.walkPhase) : 0, breath, weight);
    this.ground();
  }

  // Attesa: sposta il peso, si guarda attorno, saluta il vicino e ogni tanto fa il suo gesto.
  private wait(f: Frame, t: number, breath: number) {
    const { def, body } = this, free = def.free, side = free ? 1 : -1, [sx, sy] = body.b.shoulder;
    const u = this.time * def.tempo + def.tempo * 9, shift = Math.sin(u * .55), look = Math.sin(u * .8) ** 5;
    f.hips[0] += .032 * shift; push(f.turn, [0, .05 * look, -.025 * shift]); push(f.chest, [0, .07 * look, .03 * shift]);
    push(f.head, [.02 * breath, .3 * look, .05 * shift]); f.face[5] = .018 * look;
    const hello = this.social && (this.time + (this.reply ? 3 : 0)) % 7 < 1.5;
    const round = u % 8.5, k = Math.sin(Math.PI * Math.min(1, Math.max(0, (round - 1) / 2.6)));
    if (hello) {
      move(f.hands[free], [side * (sx + .2 + .07 * Math.sin(t * 13)), sy + .33, .2]); move(f.poles[free], [side, -.6, -.1]);
      push(f.head, [0, 0, side * .1]); f.face[0] = 1.2; f.face[1] = .5; f.face[2] = .03;
    } else if (k > 0) def.habit(f, (round - 1) * 1.2, Math.min(1, k * 1.7));
  }

  private solve(f: Frame) {
    const { hips, chest, head, arms, legs, b } = this.body;
    hips.position.set(f.hips[0], b.hip + f.hips[1], f.hips[2]);
    hips.rotation.set(f.turn[0], f.turn[1], f.turn[2]);
    chest.rotation.set(f.chest[0], f.chest[1], f.chest[2]);
    head.rotation.set(f.head[0], f.head[1], f.head[2]);
    arms.forEach(({ arm, elbow, hand }, i) => {
      const [x, y, z] = f.hands[i];
      reach(arm, elbow, b.arm, b.fore, [x, y - b.chest, z], f.poles[i] as [number, number, number]);
      this.euler.set(f.wrists[i][0], f.wrists[i][1], f.wrists[i][2]);
      hand.quaternion.setFromEuler(this.euler);
      if (f.grip[i] > .01) {
        this.level.setFromEuler(this.euler).multiply(this.grips[i]);
        hand.quaternion.slerp(this.spin.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(this.level), f.grip[i]);
      }
    });
    hips.updateMatrix();
    this.inverse.copy(hips.matrix).invert();
    const half = (b.hip - .11) / 2;
    legs.forEach(({ thigh, calf, foot }, i) => {
      const [x, y, z, pitch] = f.feet[i];
      this.foot.set(x, y + .09 + Math.max(0, pitch) * .09, z).applyMatrix4(this.inverse);
      reach(thigh, calf, half, half, [this.foot.x, this.foot.y, this.foot.z], [(i ? 1 : -1) * .16, 0, 1], true);
      // La suola resta parallela alla base, qualunque cosa faccia la gamba.
      this.spin.copy(hips.quaternion).multiply(thigh.quaternion).multiply(calf.quaternion).invert();
      foot.quaternion.setFromEuler(this.euler.set(pitch, (i ? 1 : -1) * .16, 0)).premultiply(this.spin);
    });
  }

  private expression(v: number[], still: boolean) {
    const { eyes, pupils, brows, smile, laugh, joy, b } = this.body, [mood, open, raise, frown, lid, gx, gy, glee] = v;
    const blink = (this.time * this.def.tempo + 1) % 3.7;
    const lids = still ? 1 : Math.min(1, Math.abs(blink - .06) / (blink < .06 ? .06 : .11));
    const shutEyes = glee > .55;
    eyes.scale.set(shutEyes ? .001 : 1, shutEyes ? .001 : Math.max(.07, lid * (.08 + .92 * lids)), shutEyes ? .001 : 1);
    joy.scale.setScalar(shutEyes ? 1 : .001);
    pupils.position.x = gx; pupils.position.y = gy;
    brows.forEach((o, i) => {
      const s = i ? 1 : -1;
      o.position.y = b.head + .13 - b.neck + raise;
      o.rotation.z = s * frown * .42;
    });
    // La bocca chiusa si curva verso il basso, quella aperta la sostituisce.
    const shut = Math.max(0, 1 - open * 1.6);
    smile.scale.set(.35 + .65 * Math.max(shut, .02), Math.max(.02, shut) * (mood < 0 ? Math.min(-.25, mood) : Math.max(.3, mood)), 1);
    smile.visible = shut > .03;
    // Socchiusa, la bocca sale verso la parte più sporgente del viso.
    laugh.position.z = this.mouthZ + .03 * (1 - Math.min(1, open));
    laugh.scale.set(.5 + .5 * open, Math.max(.001, open), open < .03 ? .001 : 1);
  }

  // Capelli, mantello, sciarpa e sacco arrivano un attimo dopo il corpo.
  private follow(dt: number, still: boolean, stride: number, breath: number, weight: number) {
    const { tail, fabric, scarf, load, cap } = this.body, k = still ? 1 : 1 - Math.exp(-dt * 9), f = this.now, d = this.drag;
    const speed = this.pose === 'run' ? 1 : this.pose === 'walk' ? .7 : 0;
    d.x = lerp(d.x, .32 * speed + .22 * weight + .7 * Math.max(0, f.hips[1]), k);
    d.y = lerp(d.y, .22 * stride - .8 * f.turn[2], k);
    d.z = lerp(d.z, -.5 * (f.head[1] + f.chest[1]), k);
    const q = still ? 0 : 1;
    tail.rotation.set(-d.x * 1.1 * q, d.z * .5 * q, (d.y + .04 * breath + d.z * .4) * q);
    fabric.rotation.set((d.x * 1.3 + .03 * breath) * q, 0, d.y * .5 * q);
    scarf.rotation.set(-d.x * .6 * q, 0, (d.y + .05 * breath) * q);
    load.rotation.set(f.prop[0] - d.x * .22 * q, f.prop[1], f.prop[2] + d.y * .45 * q);
    cap.position.y = this.body.b.head + .16 - this.body.b.neck + (still ? 0 : Math.max(0, .05 * weight));
  }
}
