import { Body, GOLD, RED, WHITE, mix, skull } from './body';
import { move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { BROLLY, LOW, carry } from './wardrobe';

const TRACK = 0xcf3638, HAIR = 0x4a2f22, WOOD = 0x6d3b22;

export const atleta: CastDef = {
  tempo: 1.26, free: 0, mood: { open: .9, joy: 1 },
  gait: { beat: 1.28, stride: .33, lift: .27, bounce: .08, sway: .015, lean: .24, crouch: .02, width: .1, swing: .26 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .74, waist: .9, chest: .97, shoulder: [.262, 1.21], arm: .255, fore: .24, legs: .11, head: 1.63, neck: 1.285,
      skull: skull(.32, .365, 1.02), skin: 0xb87445, shade: 0x935530, mouth: .2,
    }, {
      hands: [umbrella ? BROLLY : [-.29, .86, .12], holds ? [.44, 1.44, .17] : LOW[1]],
      poles: [[-1, 0, -.35], [1, -.5, -.05]], wrists: [[0, .4, .3], [0, 0, 0]], feet: [[-.16, 0, .04], [.16, 0, -.03]], lean: -.03,
    }, look, detail);
    const { s, chest, torso, head } = b, red = b.coat ?? TRACK, dark = mix(red, 0x2a0508, .35);
    const top = new Form([[.66, .222, .184], [.72, .238, .198], [.85, .228, .188], [1.0, .254, .208, 0, .01], [1.12, .264, .194, 0, .004], [1.21, .21, .155], [1.285, .125, .118]], 2.35);
    s.loft(top, 0xf4f5f8, b.skirt, { seg: 28, sub: 3, caps: true });
    // Sprone rosso, più basso sotto le braccia
    s.grid(8, 32, (r, c) => { const a = c / 32 * 6.2832, lo = 1.1 - .1 * Math.sin(a) ** 2; return top.point(a, lo + (1.283 - lo) * r / 8, r ? .007 : -.004); }, red, torso);
    s.loft([[.64, .235, .197], [.705, .25, .211]], red, b.skirt, { seg: 24, sub: 1 }); b.neck(.105);
    s.seam([[0, .68], [0, .9], [0, 1.08], [0, 1.2]], top, .0065, 0xaab2bd, torso, .003);
    for (const k of [-1, 1]) { s.grid(3, 4, (r, c) => { const u = c / 4, v = r / 3; return [k * (.014 + .115 * u), 1.325 - .095 * v - .015 * u, .108 + .07 * v * (1 - .3 * u) - .07 * u * u]; }, red, chest); s.seam([[k * .1, .77], [k * .155, .85]], top, .009, red, torso, .004); }
    s.loft([[1.24, .148, .138], [1.33, .135, .13]], red, chest, { from: .35, to: 5.93, seg: 18, sub: 1 });
    // Medaglia al collo
    for (const k of [-1, 1]) for (const [q, col] of [[-.012, 0x2f62b0], [0, WHITE], [.012, 0x2f62b0]] as const) s.tube([[k * (.115 + q), 1.27, .08], [k * (.07 + q), 1.14, top.front(.07, 1.14) + .018], [k * .008 + q, 1.0, top.front(0, 1.0) + .02]], .0075, col, torso, { seg: 5, rows: 8 });
    const mz = top.front(0, .95) + .03; s.ball([0, .945, mz], [.062, .062, .015], GOLD, torso, { seg: 16 }); s.ball([0, .945, mz + .008], [.044, .044, .012], 0xffd766, torso, { seg: 12 }); s.rod([-.004, .92, mz + .022], [.004, .97, mz + .022], .007, .007, 0xb97f1e, torso, 5);
    for (const i of [0, 1] as const) {
      const k = i ? 1 : -1, x = k * b.b.legs, [sx] = b.b.shoulder;
      b.leg(i, red, [.088, .1, .1, .112, .124], .11); s.loft([[.1, .084, .09, x], [.145, .092, .098, x]], dark, b.trouser(i), { seg: 12, sub: 1 });
      for (const z of [-.02, .02]) s.tube([[x + k * .092, .15, z], [x + k * .108, .3, z], [x + k * .11, .44, z], [x + k * .124, .66, z]], .008, WHITE, b.trouser(i), { seg: 5, rows: 10 });
      b.shoe(i, 0xf6f6f8, 0xd7dbe2, { w: .092, l: .178, h: .088, toe: WHITE });
      for (const q of [0, 1]) { s.rod([x + k * .083, .035, .03 + q * .035], [x + k * .07, .09, .01 + q * .035], .009, .009, RED, b.legs[i].foot, 6); s.rod([x - .03, .11 - q * .02, .09 + q * .035], [x + .03, .11 - q * .02, .09 + q * .035], .007, .007, 0xd0d4db, b.legs[i].foot, 5); }
      b.armTube(i, red, [.078, .087, .092, .102, .108], { from: .06, seg: 14 }); b.armTube(i, dark, [.08, .081], { from: .04, to: .1, sub: 1 });
      for (const z of [-.018, .018]) s.tube([[k * (sx + .084), .8, z], [k * (sx + .093), .95, z], [k * (sx + .106), 1.1, z], [k * (sx + .1), 1.2, z]], .008, WHITE, b.sleeve(i), { seg: 5, rows: 12 });
      b.fist(i, b.b.skin, { size: 1.05 });
    }
    b.face({ iris: 0x4a2a16, hair: 0x33201a, eye: [.054, .06], gap: .124, nose: [.047, .042, .056], noseTint: 0xa9653a, brow: .021, browTilt: -.03, mouth: .108, blush: 0xc8683c, ears: 1, lash: 0x1d100c });
    const hatted = b.hat === 'straw';
    b.shell((a) => { const q = Math.abs(a); return q < 1.05 ? .2 : q < 1.5 ? -.04 : -.17; }, hatted ? () => .28 : null, (a, v) => .03 + (hatted ? 0 : .02 * Math.sin(v * Math.PI)) + .005 * Math.cos(a * 11), (_r, c) => c % 4 ? HAIR : 0x5e3d2b, head, { seg: 34, rows: 8 });
    // Ciuffi spettinati e fascia sulla fronte
    if (b.hat === 'own' || b.hat === 'none') for (let i = 0; i < 11; i++) { const a = -1.5 + i * .3, row = i % 2, x = Math.sin(a) * (.2 - row * .05), z = .2 - row * .13 - .04 * Math.abs(a); s.tube([[x * .9, 1.885 - .05 * Math.abs(a), z], [x * 1.12, 2.0 - .06 * Math.abs(a), z + .02], [x * 1.4 + .04, 2.075 - .08 * Math.abs(a) + .02 * row, z - .02]], (u) => .066 * (1 - u) ** .7 + .004, i % 3 ? HAIR : 0x5e3d2b, head, { seg: 7, rows: 5 }); }
    b.shell((a) => .17 - .02 * Math.cos(a), (a) => .255 - .02 * Math.cos(a), .052, red, b.cap, { seg: 32, rows: 3 });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      // Coppa: la mano stringe lo stelo, la base di legno sta sotto.
      const cx = x - .02, cz = z + .07, o = y - .03;
      s.box([cx, o - .15, cz], [.19, .1, .16], WOOD, hand, undefined, 5); s.box([cx, o - .095, cz], [.15, .025, .13], mix(WOOD, 0xd08a50, .3), hand, undefined, 6); s.box([cx, o - .15, cz + .08], [.09, .045, .01], GOLD, hand, undefined, 7);
      s.loft([[o - .085, .055, .055, cx, cz], [o - .03, .024, .024, cx, cz], [o + .05, .022, .022, cx, cz], [o + .09, .045, .045, cx, cz], [o + .13, .105, .105, cx, cz], [o + .22, .138, .138, cx, cz], [o + .34, .155, .155, cx, cz]], GOLD, hand, { seg: 22, sub: 2 });
      s.loft([[o + .13, .001, .001, cx, cz], [o + .15, .1, .1, cx, cz], [o + .34, .145, .145, cx, cz]], 0xb97f1e, hand, { seg: 18, sub: 1 });
      s.tube(Array.from({ length: 14 }, (_, i) => [cx + .155 * Math.sin(i * .4488), o + .342, cz + .155 * Math.cos(i * .4488)] as V3), .013, 0xffd766, hand, { closed: true, rows: 26, seg: 6 });
      for (const k of [-1, 1]) s.tube([[cx + k * .145, o + .3, cz], [cx + k * .23, o + .32, cz], [cx + k * .24, o + .22, cz], [cx + k * .17, o + .15, cz], [cx + k * .1, o + .13, cz]], .0165, GOLD, hand, { seg: 7, rows: 14 });
    });
    b.extras(.37, .21);
    return b;
  },
  // Riscaldamento: saltelli sul posto e braccio in tensione.
  habit(f, t, k) { const h = Math.abs(Math.sin(t * 6)); f.hips[1] += .035 * h * k; f.feet[Math.sin(t * 6) > 0 ? 0 : 1][1] += .07 * h * k; move(f.hands[0], [-.48, 1.42, .1], k); move(f.poles[0], [-1, -.5, 0], k); push(f.head, [0, -.32, 0], k); },
  // Scatto: ginocchia alte, coppa stretta e braccio libero che spinge.
  walk(f, p) { f.hands[0] = [-.36, 1.0 + .16 * Math.cos(p + Math.PI), .1 + .26 * Math.cos(p + Math.PI)]; f.poles[0] = [-.5, -.1, -1]; move(f.hands[1], [.45, 1.24, .3], .85); f.grip[1] = 1; },
  acts: {
    // Coppa in alto a due tempi e grande salto.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 6)); f.hips[1] += .24 * h * w; f.feet.forEach((q, i) => { q[1] += .24 * h * w; q[0] *= 1 + .5 * h; q[2] += (i ? -.08 : .08) * h; q[3] += .4 * h; }); move(f.hands[1], [.38, 1.6 + .04 * h, .12]); f.grip[1] = 1; move(f.hands[0], [-.44, 1.5, .12]); move(f.poles[0], [-1, -.3, 0]); push(f.head, [-.12, 0, 0]); },
    // Bacia la coppa.
    collect(f, t) { move(f.hands[1], [.17, 1.26 + .02 * Math.sin(t * 9), .44]); f.grip[1] = 1; push(f.head, [.06, .14, 0]); f.hips[1] += .03 * Math.abs(Math.sin(t * 9)); },
    // Piegamenti.
    build(f, t) { const d = Math.sin(t * 7) * .5 + .5; f.hips[1] -= .2 * d; push(f.chest, [.16 * d, 0, 0]); push(f.head, [-.12 * d, 0, 0]); move(f.hands[0], [-.24, 1.1, .4]); },
    surprise(f) { move(f.hands[0], [-.42, 1.4, .22]); move(f.poles[0], [-1, -.5, 0]); push(f.chest, [-.15, 0, 0]); },
    defeat(f) { move(f.hands[1], [.3, .85, .34]); f.grip[1] = 1; },
  },
};
