import * as T from 'three';
import type { Appearance } from '../../../engine';
import { reach } from './limb';
import { Form, Sculptor, gloss, smooth, type Paint, type Ring, type Skin, type V3, type Weights } from './sculpt';

export const INK = 0x1c2030, GOLD = gloss(0xf2b632), WHITE = 0xfbfaf4, RED = 0xc9333a, STEEL = gloss(0xa8b2bb), GLASS = gloss(0x9fd8e0), PATENT = gloss(0x1b1c26);

export interface Build {
  hip: number; waist: number; chest: number;
  shoulder: readonly [number, number];
  arm: number; fore: number;
  legs: number; // distanza di ciascuna gamba dal centro
  head: number; neck: number;
  skull: Form; // altezze riferite al centro della testa
  skin: number; shade: number;
  mouth?: number; // distanza della bocca dal centro della testa
}

// Posa di scena: dove stanno le mani quando il personaggio aspetta. Indice 0 = sinistra di chi guarda.
export interface Stance {
  hands: [V3, V3];
  poles: [V3, V3];
  wrists?: [V3, V3];
  hips?: V3; lean?: number;
  feet?: [V3, V3];
}

const SUITS: Record<string, number> = { 'abito-elegante': 0x222334, 'abito-marinaio': 0x284fa0, 'abito-alpino': 0x246840, 'abito-festa': 0xc13070, 'abito-oro': GOLD };

export function mix(a: number, b: number, k: number) {
  return new T.Color(a).lerp(new T.Color(b), k).getHex();
}

// Teschio di base, con mandibola regolabile.
export function skull(w: number, h: number, jaw = 1, d = w): Form {
  return new Form([
    [-h, .07 * jaw, .1, 0, .05], [-h * .94, w * .42 * jaw, d * .55, 0, .035], [-h * .74, w * .71 * jaw, d * .8, 0, .02],
    [-h * .42, w * (.45 + .46 * jaw), d * .95, 0, .006], [0, w, d], [h * .38, w * .97, d * .98], [h * .7, w * .76, d * .78],
    [h * .91, w * .42, d * .44], [h, .012, .012],
  ] as Ring[], 2.15);
}

const EYE = gloss(0xfcfbf6);

// Come nei disegni: bordo scuro sulle forme tonde, luce morbida sulla stoffa, riflessi sui metalli.
function paintedMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .74, side: T.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float gloss; varying float vGloss;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGloss=gloss;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGloss;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.24,vGloss);')
      .replace('#include <opaque_fragment>', `float facing=abs(dot(normalize(normal),normalize(vViewPosition)));
        outgoingLight*=mix(.42,1.,smoothstep(.06,.44,facing));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'personaggi';
  return m;
}

export class Body {
  readonly s: Sculptor;
  readonly hips: T.Bone; readonly chest: T.Bone; readonly head: T.Bone;
  readonly fabric: T.Bone; readonly scarf: T.Bone; readonly cap: T.Bone; readonly tail: T.Bone; readonly load: T.Bone;
  readonly eyes: T.Bone; readonly pupils: T.Bone; readonly brows: T.Bone[]; readonly smile: T.Bone; readonly laugh: T.Bone; readonly joy: T.Bone;
  readonly arms: { arm: T.Bone; elbow: T.Bone; hand: T.Bone }[];
  readonly legs: { thigh: T.Bone; calf: T.Bone; foot: T.Bone }[];
  readonly coat?: number;
  readonly holds: boolean; readonly umbrella: boolean; readonly hat: 'own' | 'straw' | 'crown' | 'none';
  // Con un mantello addosso spariscono fiocchi e bombole che lo bucherebbero.
  readonly cloaked: boolean;

  constructor(readonly b: Build, readonly stance: Stance, readonly look: Appearance, detail = 1, extra: { tail?: V3; load?: V3 } = {}) {
    const s = this.s = new Sculptor(detail), gear = look.accessory;
    this.coat = Object.hasOwn(SUITS, look.outfit ?? '') ? SUITS[look.outfit!]
      : look.accentColor && /^#[0-9a-f]{6}$/i.test(look.accentColor) ? parseInt(look.accentColor.slice(1), 16) : undefined;
    this.umbrella = gear === 'acc-ombrello';
    this.holds = look.item !== 'empty' && look.item !== 'capeOnly';
    this.cloaked = !!look.cape && (look.item === 'cape' || look.item === 'capeOnly');
    this.hat = gear === 'acc-corona' ? 'crown' : gear === 'acc-cappello-paglia' ? 'straw' : look.hat ? 'own' : 'none';

    this.hips = s.joint('hips', null, 0, b.hip);
    this.chest = s.joint('chest', this.hips, 0, b.chest);
    this.fabric = s.joint('fabric', this.chest, 0, b.shoulder[1], -.16);
    this.scarf = s.joint('scarf', this.chest, .1, b.neck - .02, .2);
    this.load = s.joint('load', this.chest, ...(extra.load ?? [0, b.chest, 0]) as [number, number, number]);
    this.head = s.joint('head', this.chest, 0, b.neck);
    this.cap = s.joint('cap', this.head, 0, b.head + .16);
    this.tail = s.joint('locks', this.head, ...(extra.tail ?? [0, b.head, 0]) as [number, number, number]);
    const f = (x: number, y: number) => b.skull.front(x, y);
    this.eyes = s.joint('eyes', this.head, 0, b.head, f(.13, 0));
    this.pupils = s.joint('pupils', this.eyes, 0, b.head, f(.13, 0));
    this.brows = [-1, 1].map((k) => s.joint('brow' + k, this.head, k * .14, b.head + .13, f(.14, .13)));
    const my = -(b.mouth ?? .19);
    this.smile = s.joint('smile', this.head, 0, b.head + my, f(0, my));
    this.laugh = s.joint('laugh', this.head, 0, b.head + my, f(0, my));
    this.joy = s.joint('joy', this.head, 0, b.head, f(.13, 0));
    this.arms = [-1, 1].map((k) => {
      const [x, y] = b.shoulder;
      const arm = s.joint('arm' + k, this.chest, k * x, y);
      const elbow = s.joint('elbow' + k, arm, k * x, y - b.arm);
      return { arm, elbow, hand: s.joint('hand' + k, elbow, k * x, y - b.arm - b.fore) };
    });
    this.legs = [-1, 1].map((k) => {
      const thigh = s.joint('thigh' + k, this.hips, k * b.legs, b.hip - .02);
      const calf = s.joint('calf' + k, thigh, k * b.legs, .09 + (b.hip - .11) * .5);
      return { thigh, calf, foot: s.joint('foot' + k, calf, k * b.legs, .09) };
    });
  }

  // Disegna un oggetto già al suo posto nella posa di scena: segue la mano in ogni movimento.
  hold(i: 0 | 1, draw: (hand: T.Bone, at: V3) => void) {
    const { arm, elbow, hand } = this.arms[i], { b, stance } = this;
    const rest = hand.matrixWorld.clone(), p = stance.hands[i], w = stance.wrists?.[i] ?? [0, 0, 0];
    reach(arm, elbow, b.arm, b.fore, [p[0], p[1] - b.chest, p[2]], stance.poles[i]);
    hand.rotation.set(w[0], w[1], w[2]);
    hand.updateWorldMatrix(true, false);
    const frame = rest.multiply(hand.matrixWorld.clone().invert());
    for (const o of [arm, elbow, hand]) o.rotation.set(0, 0, 0);
    hand.updateWorldMatrix(true, false);
    this.s.within(frame, () => draw(hand, p));
  }

  // Busto morbido fra bacino e petto; sotto il bacino la stoffa accompagna le gambe.
  torso = (_x: number, y: number): Weights => {
    const k = smooth(this.b.hip + .04, this.b.chest + .08, y);
    return [[this.chest, k], [this.hips, 1 - k]];
  };
  skirt = (x: number, y: number): Weights => {
    const { hip } = this.b;
    if (y >= hip) return this.torso(x, y);
    const k = Math.min(.62, (hip - y) * 2.1), side = smooth(-.13, .13, x);
    return [[this.hips, 1 - k], [this.legs[0].thigh, k * (1 - side)], [this.legs[1].thigh, k * side]];
  };
  sleeve(i: 0 | 1): Skin {
    const { arm, elbow } = this.arms[i], y0 = this.b.shoulder[1] - this.b.arm;
    return (_x, y) => { const k = smooth(y0 - .07, y0 + .07, y); return [[arm, k], [elbow, 1 - k]]; };
  }
  trouser(i: 0 | 1): Skin {
    const { thigh, calf } = this.legs[i], knee = .09 + (this.b.hip - .11) * .5;
    return (_x, y) => {
      const k = smooth(knee - .08, knee + .08, y), h = smooth(this.b.hip - .08, this.b.hip + .06, y);
      return [[thigh, k * (1 - h)], [calf, 1 - k], [this.hips, k * h]];
    };
  }

  // Raggi dal polso alla spalla.
  armTube(i: 0 | 1, paint: Paint, radii: readonly number[], o: { from?: number; to?: number; seg?: number; sub?: number } = {}) {
    const { shoulder: [x, y], arm, fore } = this.b, k = i ? 1 : -1, bottom = y - arm - fore;
    const lo = bottom + (o.from ?? 0) * (arm + fore), hi = bottom + (o.to ?? 1) * (arm + fore), n = radii.length - 1;
    const rings = radii.map((r, j) => [lo + (hi - lo) * j / n, r, r, k * x, 0] as Ring);
    if ((o.to ?? 1) >= 1) rings.push([hi + radii[n] * .62, radii[n] * .72, radii[n] * .74, k * (x - .012), 0], [hi + radii[n] * .86, .012, .012, k * (x - .03), 0]);
    this.s.loft(new Form(rings, 2), paint, this.sleeve(i), { seg: o.seg ?? 12, sub: o.sub ?? 2, caps: true });
  }

  leg(i: 0 | 1, paint: Paint, radii: readonly number[], hem = .1) {
    const { legs, hip } = this.b, x = (i ? 1 : -1) * legs, n = radii.length - 1;
    this.s.loft(new Form(radii.map((r, j) => [hem + (hip + .03 - hem) * j / n, r, r * 1.06, x, 0] as Ring), 2.2), paint, this.trouser(i), { seg: typeof paint === 'number' ? 12 : 24, caps: true });
  }

  shoe(i: 0 | 1, upper: number, sole: number, o: { w?: number; l?: number; h?: number; toe?: number } = {}) {
    const s = this.s, x = (i ? 1 : -1) * this.b.legs, { foot } = this.legs[i];
    const w = o.w ?? .1, l = o.l ?? .175, h = o.h ?? .1;
    s.ball([x, .035, .055], [w, h, l], upper, foot, { e: 2.5, floor: .03 });
    s.ball([x, .07, -.03], [w * .86, h * .95, .1], upper, foot, { floor: .03 });
    if (o.toe) s.ball([x, .03, .055 + l * .48], [w * 1.01, h * .82, l * .6], o.toe, foot, { e: 2.5, floor: .03 });
    s.box([x, .019, .055], [w * 2.1, .036, l * 2.09], sole, foot, undefined, 3.4);
  }

  // Mano chiusa attorno all'impugnatura, oppure aperta con le dita morbide.
  fist(i: 0 | 1, col: number, o: { size?: number; open?: boolean; cuff?: number; thumb?: boolean } = {}) {
    const s = this.s, { hand } = this.arms[i], { shoulder: [sx, y], arm, fore } = this.b;
    const k = i ? 1 : -1, x = k * sx, y0 = y - arm - fore, q = o.size ?? 1, dark = mix(col, 0x3a1608, .2);
    if (o.cuff) s.loft([[y0 - .005, .071 * q, .071 * q, x], [y0 + .05, .083 * q, .083 * q, x]], o.cuff, hand, { seg: 12, sub: 1, caps: true });
    s.ball([x, y0 - .045 * q, 0], [.062 * q, .08 * q, .074 * q], col, hand, { e: 2.3 });
    for (let j = 0; j < 4; j++) {
      const z = (.052 - j * .034) * q;
      if (o.open) s.tube([[x + k * .01, y0 - .09 * q, z], [x + k * .012, y0 - .14 * q, z * 1.3], [x - k * .012, y0 - .178 * q, z * 1.36]], .0195 * q, col, hand, { seg: 6, rows: 3 });
      else s.tube([[x + k * .04 * q, y0 - .075 * q, z], [x + k * .016 * q, y0 - .128 * q, z], [x - k * .05 * q, y0 - .103 * q, z], [x - k * .056 * q, y0 - .064 * q, z]], .021 * q, j % 2 ? col : mix(col, dark, .22), hand, { seg: 6, rows: 5 });
    }
    if (o.thumb) { s.tube([[x - k * .02, y0 - .05 * q, .05 * q], [x - k * .025, y0 - .06 * q, .11 * q], [x - k * .02, y0 - .055 * q, .185 * q]], (u) => (.027 + .006 * Math.sin(u * Math.PI)) * q, col, hand, { seg: 8, rows: 5 }); return; }
    s.tube(o.open ? [[x, y0 - .03, .055 * q], [x - k * .012, y0 - .08 * q, .098 * q], [x - k * .016, y0 - .125 * q, .1 * q]]
      : [[x - k * .02, y0 - .02 * q, .062 * q], [x - k * .05 * q, y0 - .06 * q, .086 * q], [x - k * .062 * q, y0 - .1 * q, .045 * q]], .0235 * q, col, hand, { seg: 6, rows: 4 });
  }

  // Superficie che riveste la testa fra due altezze scelte per ogni direzione: capelli, barba, maschera.
  shell(lo: (a: number) => number, hi: ((a: number) => number) | null, grow: number | ((a: number, v: number) => number), paint: Paint, bone: Skin,
    o: { from?: number; to?: number; seg?: number; rows?: number; tuck?: boolean } = {}) {
    const { skull: f, head } = this.b, from = o.from ?? 0, to = o.to ?? Math.PI * 2, seg = o.seg ?? 24, rows = o.rows ?? 8;
    const top = f.rings[f.rings.length - 1][0], tuck = o.tuck ?? true, partial = to - from < 6.28;
    this.s.grid(rows, seg, (r, c) => {
      const a = from + (to - from) * c / seg, w = Math.atan2(Math.sin(a), Math.cos(a)), v = r / rows;
      const y0 = lo(w), y1 = hi ? hi(w) : top, y = hi ? y0 + (y1 - y0) * v : y0 + (y1 - y0) * Math.sin(v * Math.PI / 2);
      let g = typeof grow === 'number' ? grow : grow(w, v);
      if (tuck && (r === 0 || (hi && r === rows) || (partial && (c === 0 || c === seg)))) g = -.02;
      if (!hi && r === rows) return [0, head + top * (1 + (typeof grow === 'number' ? grow : grow(0, 1)) / .37), f.at(9)[4]];
      const [x, , z] = f.point(a, y), k = 1 + g / .37;
      return [x * k, head + y * (y > 0 ? k : 1), z * k];
    }, paint, bone);
  }

  neck(r = .1) {
    const { neck, head, shade } = this.b;
    this.s.loft([[neck - .12, r * 1.25, r * 1.1], [neck, r, r * .96], [head - .2, r, r * .96]], shade, (_x, y) => {
      const k = smooth(neck - .06, neck + .06, y);
      return [[this.head, k], [this.chest, 1 - k]];
    }, { seg: 12 });
  }

  face(o: {
    iris: number; hair: number; eye?: readonly [number, number]; gap?: number; lash?: number; lashes?: boolean; nose?: V3; noseTint?: number;
    brow?: number; browTilt?: number; lips?: number; mouth?: number; blush?: number; ears?: number; grin?: boolean; teeth?: boolean; white?: number; stubble?: number; tooth?: number;
  }) {
    const { s, head } = this, { skull: f, head: hy, skin, shade } = this.b;
    const [ew, eh] = o.eye ?? [.066, .078], gap = o.gap ?? .135;
    s.loft(new Form(f.rings.map(([y, ...r]) => [y + hy, ...r] as unknown as Ring), f.e), skin, head, { seg: 32, sub: 3, tint: (x, y, z, base) => {
      if (z < 0) return base;
      const cheek = Math.exp(-(((Math.abs(x) - .2) / .07) ** 2) - ((y - hy + .115) / .055) ** 2);
      const chin = o.stubble === undefined ? 0 : smooth(-.08, -.17, y - hy + .1 * Math.max(0, .14 - Math.abs(x)));
      const c = mix(base, o.blush ?? shade, (o.blush === undefined ? .15 : .62) * cheek);
      return chin ? mix(c, o.stubble!, .3 * chin) : c;
    } });
    for (const k of [-1, 1]) {
      const wide = f.at(4)[1], ear = o.ears ?? 1;
      s.ball([k * (wide + .012), hy - .035, -.02], [.045 * ear, .083 * ear, .058 * ear], skin, head, { turn: [0, k * .35, -k * .12] });
      s.ball([k * (wide + .034 * ear), hy - .035, .008], [.02 * ear, .05 * ear, .034 * ear], shade, head, { seg: 8 });
      const x = k * gap, z = f.front(x, 0), turn: V3 = [0, k * .32, 0];
      const lid = o.lash ?? INK;
      s.ball([x, hy, z - .012], [ew * 1.13, eh * 1.12, .026], lid, this.eyes, { turn });
      s.ball([x, hy - .004, z - .003], [ew, eh, .028], o.white ?? EYE, this.eyes, { turn, seg: 14 });
      // Occhi che ridono: due archi che prendono il posto degli occhi aperti.
      s.tube([[x - ew, hy - .018, f.front(x - ew, -.018) + .006], [x - ew * .5, hy + .022, z + .012], [x, hy + .036, z + .016], [x + ew * .5, hy + .022, z + .012], [x + ew, hy - .018, f.front(x + ew, -.018) + .006]], (u) => .006 + .009 * Math.sin(u * Math.PI), lid, this.joy, { seg: 6 });
      const px = x - k * .008, pz = z + .017;
      s.ball([px, hy - .004, pz], [ew * .66, eh * .72, .013], mix(o.iris, 0x120a06, .45), this.pupils, { turn });
      s.ball([px, hy - .009, pz + .005], [ew * .53, eh * .59, .012], o.iris, this.pupils, { turn });
      s.ball([px, hy - .002, pz + .011], [ew * .32, eh * .37, .01], 0x0d0a0c, this.pupils, { turn, seg: 9 });
      s.ball([px - .018, hy + eh * .27, pz + .019], [ew * .2, eh * .2, .006], 0xffffff, this.pupils, { seg: 7 });
      s.ball([px + .016, hy - eh * .36, pz + .016], [ew * .1, eh * .1, .005], 0xffffff, this.pupils, { seg: 6 });
      s.tube([[x - ew * 1.1, hy + eh * .42, f.front(Math.abs(x) - k * -ew, .03) + .008], [x, hy + eh * 1.08, z + .021], [x + ew * 1.1, hy + eh * .42, f.front(x + ew * 1.1, .03) + .012]], (u) => .006 + .008 * Math.sin(u * Math.PI), lid, this.eyes, { seg: 6 });
      if (o.lashes) for (const q of [0, 1]) s.tube([[x + k * ew * (.86 + q * .16), hy + eh * (.72 - q * .32), z + .004], [x + k * ew * (1.42 + q * .14), hy + eh * (1.02 - q * .3), z - .01]], (u) => .009 * (1 - u) + .002, lid, this.eyes, { seg: 5, rows: 2 });
      const brow = this.brows[k < 0 ? 0 : 1], by = hy + .13 + (eh - .078), tilt = o.browTilt ?? 0, bw = .078, br = o.brow ?? .015;
      const bz = (bx: number) => f.front(k * bx, .14) + .012;
      s.tube([[k * (.14 - bw), by - tilt * .12, bz(.14 - bw)], [k * .13, by + .018 - tilt * .02, bz(.13)], [k * (.14 + bw), by - .02 + tilt * .13, bz(.14 + bw)]], (u) => br * (1.15 - .75 * u), o.hair, brow, { seg: 6, flat: .8 });
    }
    const n = o.nose ?? [.045, .042, .05], nt = o.noseTint ?? mix(skin, shade, .35);
    s.ball([0, hy - .083, f.front(0, -.083) + n[2] * .45], n, nt, head);
    s.ball([0, hy - .035, f.front(0, -.035) + .002], [n[0] * .5, .06, n[2] * .55], skin, head);
    // Bocca chiusa e bocca aperta stanno su due ossa: l'espressione passa dall'una all'altra.
    const m = o.mouth ?? .085, z = (x: number, y: number) => f.front(x, y - hy) + .004, my = hy - (this.b.mouth ?? .19);
    if (o.grin) {
      const p = (u: number, v: number): V3 => { const x = -m * 1.05 + m * 2.35 * u, y = my + .035 * (2 * u - .8) ** 2 - .012 + v; return [x, y, z(x, y) + .01]; };
      s.grid(2, 12, (r, c) => { const u = c / 12, h = .044 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** .6 + .012; return p(u, (r - 1) * h); }, INK, this.smile);
      for (const row of [-1, 1]) s.grid(1, 12, (r, c) => { const u = .05 + .9 * c / 12, h = .036 * Math.sin(Math.PI * u) ** .6; const q = p(u, (row < 0 ? r - 1 : r) * h + row * .002); return [q[0], q[1], q[2] + .009]; }, (_r, c) => c % 2 ? 0xfffdf4 : 0xeeeade, this.smile);
    } else {
      s.tube([[-m, my + .026, z(m, my + .026)], [-m * .5, my - .004, z(m * .5, my)], [0, my - .014, z(0, my - .014)], [m * .5, my - .004, z(m * .5, my)], [m, my + .026, z(m, my + .026)]], (u) => .0065 + .004 * Math.sin(u * Math.PI), o.lips ? mix(o.lips, 0x2a0c0a, .5) : 0x6b2a20, this.smile, { seg: 6 });
      if (o.lips) {
        s.tube([[-m * .62, my + .006, z(m * .6, my)], [-m * .2, my + .006, z(.02, my) + .004], [0, my + .001, z(0, my) + .004], [m * .2, my + .006, z(.02, my) + .004], [m * .62, my + .006, z(m * .6, my)]], (u) => .003 + .009 * Math.sin(u * Math.PI), mix(o.lips, 0x2a0c0a, .16), this.smile, { seg: 6 });
        s.tube([[-m * .52, my - .017, z(m * .5, my - .02)], [0, my - .032, z(0, my - .03) + .003], [m * .52, my - .017, z(m * .5, my - .02)]], (u) => .003 + .013 * Math.sin(u * Math.PI), o.lips, this.smile, { seg: 6 });
      } else s.tube([[-.03, my - .055, z(.03, my - .055) - .009], [.03, my - .055, z(.03, my - .055) - .009]], .008, mix(skin, shade, .45), this.smile, { seg: 5, rows: 2 });
    }
    const wide = m * .95;
    const cup = (x: number, y: number, lift: number): V3 => [x, y, z(x, y) + lift];
    const mouth = (sx: number, top: number, bottom: number, lift: number, col: number) => s.grid(4, 10, (r, c) => {
      const u = -1 + 2 * c / 10, edge = Math.sqrt(Math.max(0, 1 - u * u)), v = r / 4;
      return cup(u * sx, my + top + .018 * u * u - bottom * edge * (1 - v), lift);
    }, col, this.laugh);
    mouth(wide * 1.1, .021, .122, .004, 0x4a1512);
    mouth(wide * .93, .009, .03, .009, 0xfffaf0);
    s.ball(cup(0, my - .078, .004), [wide * .48, .022, .01], 0xd6595a, this.laugh, { seg: 8 });
  }

  // Accessori della collezione, uguali per tutti i personaggi nuovi.
  extras(crown: number, girth: number, scarf = .17) {
    const { s, look, b, head, cap } = this, gear = look.accessory, hy = b.head;
    if (look.outfit) for (const k of [-1, 1]) s.ball([k * .055, b.neck - .075, .2], [.055, .038, .035], GOLD, this.chest, { turn: [0, 0, k * .4] });
    if (this.cloaked) {
      const col = this.coat ?? parseInt(look.color.slice(1), 16) ?? RED, [sx, sy] = b.shoulder;
      s.grid(8, 12, (r, c) => {
        const a = Math.PI * (.5 + c / 12), v = r / 8, w = sx + .05 + .15 * v;
        return [Math.sin(a) * w, sy + .1 - (sy - .14) * v, -.01 + (girth + .01 + .13 * v) * Math.cos(a) + .014 * Math.sin(c * 2.6) * v];
      }, col, (_x, y) => { const k = smooth(sy + .05, sy - .3, y); return [[this.chest, 1 - k], [this.fabric, k]]; });
    }
    if (gear === 'acc-sciarpa') {
      s.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2; return [Math.sin(a) * scarf, b.neck - .015, Math.cos(a) * (scarf - .01) + .01] as V3; }), .055, RED, this.chest, { closed: true, rows: 18, seg: 8 });
      s.box([.1, b.neck - .18, Math.max(girth, scarf + .04) + .05], [.11, .32, .04], (r) => r > 1 && r < 3 ? WHITE : RED, this.scarf, [0, 0, .1], 4);
    }
    if (gear === 'acc-occhiali-sole') {
      for (const k of [-1, 1]) {
        s.ball([k * .135, hy, b.skull.front(.135, 0) + .034], [.105, .088, .022], 0x15161f, head, { e: 2.8, turn: [0, k * .3, 0] });
        s.tube([[k * .225, hy + .03, b.skull.front(.225, 0) + .02], [k * (b.skull.at(4)[1] + .025), hy + .02, .02]], .011, 0x15161f, head, { rows: 2 });
      }
      s.rod([-.045, hy + .03, b.skull.front(0, 0) + .045], [.045, hy + .03, b.skull.front(0, 0) + .045], .012, .012, GOLD, head);
    }
    if (this.hat === 'crown') {
      const y = hy + crown - .06, r = b.skull.level(crown - .06)[1] + .055;
      s.loft([[y, r, r], [y + .1, r * 1.04, r * 1.04]], GOLD, cap, { seg: 24, sub: 1 });
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        s.rod([Math.sin(a) * r * 1.03, y + .07, Math.cos(a) * r * 1.03], [Math.sin(a) * r * 1.1, y + .22, Math.cos(a) * r * 1.1], .06, .012, GOLD, cap, 6);
        s.ball([Math.sin(a) * r * 1.1, y + .23, Math.cos(a) * r * 1.1], [.03, .03, .03], i % 2 ? RED : 0x3f8fd0, cap, { seg: 7 });
      }
    }
    if (this.hat === 'straw') {
      const y = hy + .15, r = b.skull.level(.15)[1] + .05, straw: Paint = (row, c) => (row + c) % 2 ? 0xe6bd63 : 0xd9a94c;
      s.loft([[y + .03, r, r], [y - .02, r + .13, r + .12], [y - .015, r + .28, r + .25]], straw, cap, { seg: 28 });
      s.loft([[y, r + .01, r + .01], [y + .15, r * .98, r * .98], [y + .28, r * .84, r * .84], [y + .33, .02, .02]], straw, cap, { seg: 28 });
      s.loft([[y + .02, r + .022, r + .022], [y + .1, r + .015, r + .015]], RED, cap, { seg: 24, sub: 1 });
    }
    if (this.umbrella) this.hold(0, (hand, [x, y, z]) => {
      const top = y + 1.15;
      s.rod([x, y - .22, z], [x, top + .06, z], .017, .014, INK, hand, 7);
      s.grid(6, 16, (r, c) => { const a = c / 16 * Math.PI * 2, v = r / 6, q = .5 * Math.sin(v * Math.PI / 2); return [x + Math.sin(a) * q, top - .24 * (1 - Math.cos(v * Math.PI / 2)) - (c % 2 ? .012 * v : 0), z + Math.cos(a) * q]; }, (_r, c) => c % 4 < 2 ? 0xf381a4 : WHITE, hand);
    });
  }

  finish() {
    const mesh = new T.SkinnedMesh(this.s.build(), paintedMaterial());
    mesh.add(this.hips);
    mesh.bind(new T.Skeleton(this.s.bones));
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2.4);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
