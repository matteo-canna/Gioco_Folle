import { Body, GOLD, PATENT, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { BROLLY, LOW, buttons, carry, hair, moustache, toque } from './wardrobe';

const LINEN = 0xf7f9fc, HAIR = 0x4a2a1a;

export const chef: CastDef = {
  tempo: 1.0, free: 0, grip: [0, .9], mood: { open: .8, joy: 1 },
  gait: { beat: .98, stride: .15, lift: .1, bounce: .05, sway: .07, lean: .02, crouch: .02, width: .135, swing: .04 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .58, waist: .8, chest: .87, shoulder: [.275, 1.12], arm: .25, fore: .22, legs: .125, head: 1.56, neck: 1.2,
      skull: skull(.36, .35, 1.12), skin: 0xf3b48a, shade: 0xda8f68, mouth: .2,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.45, 1.14, .24] : LOW[0], holds ? [.3, .92, .37] : LOW[1]],
      poles: [[-1, -.7, -.1], [1, -.4, -.5]], lean: -.04,
    }, look, detail);
    const { s, chest, torso, skirt } = b, linen = b.coat ?? LINEN, fold = mix(linen, 0x6a7f9f, .3);
    const jacket = new Form([[.5, .265, .24], [.62, .292, .272, 0, .012], [.78, .312, .3, 0, .02], [.92, .298, .268, 0, .014], [1.05, .28, .222], [1.14, .23, .18], [1.205, .135, .13]], 2.25);
    s.loft(jacket, linen, skirt, { seg: 28, caps: true }); b.neck(.12);
    s.loft([[1.165, .155, .148], [1.225, .142, .138]], linen, chest, { seg: 20, sub: 1 });
    s.seam([[-.14, .82], [-.145, .95], [-.12, 1.1], [-.04, 1.19]], jacket, .006, fold, torso, .003);
    for (const k of [-1, 1]) buttons(b, jacket, k * .085 + (k < 0 ? .005 : 0), [.86, .95, 1.04, 1.12], 0xdfe5ee, .019, .008);
    // Grembiule annodato in vita
    const apron = new Form([[.27, .27, .25], [.42, .285, .265], [.6, .305, .288, 0, .012], [.78, .322, .312, 0, .02]], 2.25);
    s.loft(apron, WHITE, skirt, { from: -1.25, to: 1.25, seg: 22, sub: 3 });
    s.tube(Array.from({ length: 24 }, (_, i) => apron.point(i / 24 * 6.2832, .765, .001)), .012, fold, torso, { closed: true, rows: 40, seg: 6 });
    s.tube(Array.from({ length: 9 }, (_, i) => apron.point(-1.25 + 2.5 * i / 8, .275, 0)), .006, fold, skirt, { seg: 5 });
    if (!b.cloaked) for (const k of [-1, 1]) s.tube([[0, .77, -.3], [k * .07, .81, -.335], [k * .085, .75, -.335], [0, .77, -.3], [k * .05, .66, -.33], [k * .07, .57, -.32]], .012, WHITE, b.hips, { seg: 6, rows: 14 });
    for (const i of [0, 1] as const) {
      b.leg(i, (_r, c) => c % 4 ? 0x363a44 : 0x767b88, [.115, .108, .112, .125, .14], .1); b.shoe(i, PATENT, 0x0c0c12, { w: .104, l: .175, h: .09 });
      b.armTube(i, linen, [.09, .092, .098, .11, .116], { from: .1, seg: 14 }); b.armTube(i, mix(linen, fold, .3), [.1, .1], { from: .08, to: .18, sub: 1 });
      b.fist(i, b.b.skin, { size: 1.1 });
    }
    b.face({ iris: 0x5a3216, hair: HAIR, eye: [.05, .054], gap: .13, nose: [.066, .056, .068], noseTint: 0xe8906a, brow: .024, browTilt: -.02, mouth: .1, blush: 0xec8a68, ears: 1.05, lash: 0x2a1812 });
    hair(b, HAIR, { front: .24, side: -.04, back: -.13 }); moustache(b, 0x3a2016, { w: .2, r: .04, curl: .06, q: -.13 });
    if (b.hat === 'own') toque(b, WHITE);
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const o: V3 = [x, y - .02, z + .08], p = (u: number): V3 => [o[0] + u * -.1, o[1] + u, o[2] + u * .06], wood = 0xb98344;
      s.tube([p(-.16), p(0), p(.26)], (u) => .02 - .004 * Math.sin(u * Math.PI), wood, hand, { seg: 8, rows: 6 }); s.ball(p(.33), [.062, .092, .03], wood, hand, { turn: [0, 0, .1] }); s.ball([p(.335)[0], p(.335)[1], p(.335)[2] + .016], [.044, .068, .02], 0x8d5d2a, hand, { turn: [0, 0, .1] });
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const cx = x - .33, cy = y - .03, cz = z + .17;
      s.tube([[x + .07, y - .04, z + .04], [x - .03, y - .05, z + .085], [cx + .17, cy + .035, cz - .06]], .02, 0xc98d22, hand, { seg: 8, flat: .7 });
      s.loft([[cy - .05, .14, .125, cx, cz], [cy - .03, .17, .152, cx, cz], [cy + .04, .2, .178, cx, cz]], GOLD, hand, { seg: 24, sub: 1, caps: false }); s.loft([[cy - .05, .001, .001, cx, cz], [cy - .049, .14, .125, cx, cz]], 0xb97f1e, hand, { seg: 20, sub: 1 });
      s.tube(Array.from({ length: 16 }, (_, i) => [cx + .2 * Math.sin(i * .3927), cy + .042, cz + .178 * Math.cos(i * .3927)] as V3), .01, 0xe9b54a, hand, { closed: true, rows: 28, seg: 6 });
      s.loft([[cy + .012, .182, .162, cx, cz], [cy + .016, .001, .001, cx, cz]], 0x8d3a1c, hand, { seg: 20, sub: 1 });
      for (const [u, v, r, c] of [[-.08, .04, .05, 0xc65032], [.03, .06, .045, 0xd98a3c], [.08, -.02, .046, 0xc65032], [-.02, -.05, .042, 0xe0a850], [-.1, -.05, .036, 0x5d9e4a], [.05, .02, .034, 0x5d9e4a]] as const) s.ball([cx + u, cy + .035, cz + v], [r, r * .7, r * .9], c, hand, { seg: 9 });
      // Il bocconcino che salta
      s.tube([[cx - .07, cy + .16, cz + .02], [cx - .06, cy + .21, cz + .02], [cx - .1, cy + .25, cz + .02]], (u) => .024 - .012 * Math.abs(u - .4), 0xe89a68, hand, { seg: 7 }); s.ball([cx + .04, cy + .22, cz], [.017, .015, .016], GOLD, hand, { seg: 7 });
    });
    b.extras(.35, .27);
    return b;
  },
  // Assaggia dal mestolo e approva.
  habit(f, t, k) {
    move(f.hands[0], [-.2, 1.2, .43], k); move(f.wrists[0], [.2, -.4, -.5], k); f.grip[0] = k; const yes = Math.sin(t * 6); push(f.head, [.06 + .06 * yes, -.1, .06], k); f.face[1] = lerp(f.face[1], .35 + .25 * Math.abs(yes), k); push(f.hands[1], [0, .03 * Math.sin(t * 3), 0], k);
  },
  // Passetti dondolanti con la padella in equilibrio.
  walk(f, p) { push(f.turn, [0, 0, .07 * Math.sin(p)]); push(f.chest, [0, 0, -.06 * Math.sin(p)]); f.grip = [.6, 1]; push(f.hands[1], [0, .025 * Math.sin(p * 2), 0]); },
  acts: {
    // Fa saltare la padella.
    cheer(f, t, w) {
      const u = Math.sin(t * 7), h = Math.max(0, u); f.hips[1] += .06 * h * w; push(f.hands[1], [0, .16 * h, .05 * h]); f.wrists[1] = [-.35 * h, 0, 0]; f.grip[1] = 1; move(f.hands[0], [-.44, 1.36 + .06 * h, .16]); push(f.head, [-.12, .12, .06 * u]); push(f.chest, [-.05, 0, .05 * u]);
    },
    // Bacio alle dita: perfetto!
    collect(f, t) { const k = Math.sin(t * 5) * .5 + .5; move(f.hands[0], [lerp(-.1, -.36, k), lerp(1.28, 1.4, k), .42]); move(f.poles[0], [-1, -.5, 0]); push(f.head, [-.05, -.1, .08]); },
    // Rimesta con energia.
    build(f, t) { move(f.hands[0], [-.08 + .05 * Math.cos(t * 11), 1.32, .44 + .05 * Math.sin(t * 11)]); f.wrists[0] = [Math.PI * .8, 0, 0]; f.grip[0] = 1; push(f.chest, [.1, 0, .03 * Math.sin(t * 11)]); push(f.head, [.12, 0, 0]); },
    surprise(f) { push(f.hands[0], [-.04, .18, 0]); push(f.hands[1], [0, .12, .04]); push(f.chest, [-.15, 0, 0]); },
    defeat(f) { push(f.hands[1], [0, -.06, 0]); push(f.head, [-.12, 0, 0]); },
  },
};
