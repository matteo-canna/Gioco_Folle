import { Body, GOLD, mix, skull } from './body';
import { move, push, type CastDef } from './act';
import { Form, gloss, type Paint, type V3 } from './sculpt';
import { BROLLY, LOW, bootLeg, carry, collar, hair, moustache } from './wardrobe';

const GREEN = 0x3b8a45, HAIR = 0x6a4326, STRAW = 0xdcb25c, GLOVE = 0x9a7638, ZINC = gloss(0xa3adb2), CLAY = 0xb8623a;

export const giardiniere: CastDef = {
  tempo: .86, free: 0, grip: [.6, 1],
  gait: { beat: .84, stride: .18, lift: .12, bounce: .03, sway: .065, lean: .05, crouch: .025, width: .145, swing: .05 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .63, waist: .82, chest: .89, shoulder: [.26, 1.125], arm: .245, fore: .225, legs: .126, head: 1.58, neck: 1.21,
      skull: skull(.345, .36, 1.06), skin: 0xf0b48c, shade: 0xd68c64, mouth: .215,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.45, .87, .15] : LOW[0], holds ? [.35, .97, .32] : LOW[1]],
      poles: [[-1, -.2, -.5], [1, -.4, -.4]], lean: -.02,
    }, look, detail);
    const { s, chest, torso, cap } = b, green = b.coat ?? GREEN, dark = mix(green, 0x0c2a14, .4), pale = mix(green, 0xffffff, .12);
    const check: Paint = (r, c) => (r % 3 === 1 ? 1 : 0) + (c % 3 === 1 ? 1 : 0) === 2 ? 0xb8935c : r % 3 === 1 || c % 3 === 1 ? 0xd2b483 : 0xecdcb8;
    const trunk = new Form([[.54, .262, .23], [.68, .276, .25, 0, .01], [.82, .274, .248, 0, .014], [.96, .268, .225, 0, .008], [1.08, .26, .195], [1.16, .19, .15], [1.225, .118, .115]], 2.3);
    s.loft(trunk, check, b.skirt, { seg: 40, sub: 4, caps: true }); b.neck(.112); collar(b, 0xe4cfa2, 1.22, .108);
    s.loft(new Form([[.51, .276, .246], [.68, .29, .265, 0, .01], [.83, .287, .262, 0, .014]], 2.3), green, b.skirt, { seg: 28, sub: 3 });
    s.loft(new Form([[.79, .293, .268, 0, .014], [.835, .292, .267, 0, .014]], 2.3), dark, torso, { seg: 28, sub: 1 });
    const front = new Form(trunk.rings.map(([y, x, z, cx, cz]) => [y, x + .012, z + .012, cx, cz] as const), 2.3);
    s.patch([[-.19, .8], [.19, .8], [.15, 1.08], [-.15, 1.08]], front, .014, green, torso, { n: 8 }); s.seam([[-.186, .82], [-.149, 1.075], [0, 1.078], [.149, 1.075], [.186, .82]], front, .006, pale, torso, .015);
    s.patch([[-.085, .9], [.085, .9], [.09, 1.02], [-.09, 1.02]], front, .024, mix(green, dark, .25), torso, { n: 4 }); s.seam([[-.09, 1.017], [-.084, .903], [.084, .903], [.09, 1.017]], front, .0045, pale, torso, .025);
    for (const k of [-1, 1]) { s.tube([[k * .125, 1.04, front.front(.125, 1.04) + .022], [k * .148, 1.12, front.front(.148, 1.12) + .016], [k * .156, 1.2, .045], [k * .14, 1.2, -.07], [k * .1, 1.06, front.front(.1, 1.06, true) - .012], [k * .04, .82, front.front(.04, .82, true) - .012]], .033, green, chest, { seg: 8, rows: 16, flat: .42 }); s.ball([k * .127, 1.05, front.front(.127, 1.05) + .042], [.025, .025, .012], GOLD, chest, { seg: 9 }); }
    for (const i of [0, 1] as const) {
      const x = (i ? 1 : -1) * b.b.legs; b.leg(i, green, [.098, .124, .13, .136, .142], .2);
      if (i) { s.patch([[x - .05, .33], [x + .05, .335], [x + .048, .43], [x - .05, .425]], new Form([[.2, .13, .138, x], [.6, .134, .142, x]]), .008, 0x7f9a4a, b.trouser(i)); }
      bootLeg(b, i, 0x86592f, .27, .118); b.shoe(i, 0x86592f, 0x3a2410, { w: .114, l: .19, h: .106 });
      b.armTube(i, b.b.skin, [.066, .074, .08], { from: .02, to: .5 }); b.armTube(i, check, [.094, .1, .106, .112], { from: .4, seg: 21, sub: 3 }); b.armTube(i, 0xd9bd8a, [.104, .104], { from: .38, to: .47, sub: 1, seg: 14 }); b.fist(i, GLOVE, { size: 1.16, cuff: mix(GLOVE, 0x3d2508, .28) });
    }
    b.face({ iris: 0x5d3a1c, hair: HAIR, eye: [.054, .061], gap: .127, nose: [.066, .058, .068], noseTint: 0xe88e68, brow: .023, browTilt: -.05, mouth: .075, blush: 0xe98e6e, ears: 1.08, lash: 0x36201a });
    hair(b, HAIR, { front: .23, side: -.05, back: -.17 }); moustache(b, HAIR, { w: .18, r: .043, curl: .0 });
    if (b.hat === 'own') {
      // Paglia intrecciata, tesa sfrangiata e nastro verde
      const y = b.b.head + .17, r = .372, weave: Paint = (q, c) => (q + c) % 2 ? STRAW : 0xcb9e49;
      s.loft([[y, r, r], [y + .13, r * .95, r * .95], [y + .24, r * .82, r * .82], [y + .285, r * .5, r * .5], [y + .295, .001, .001]], weave, cap, { seg: 32, sub: 2 }); s.loft([[y + .01, r + .012, r + .012], [y + .085, r * .975 + .012, r * .975 + .012]], 0x4d8a3c, cap, { seg: 28, sub: 1 });
      s.grid(4, 40, (q, c) => { const a = c / 40 * 6.2832, u = q / 4, w = u * (.215 + .02 * Math.sin(a * 3 + 1)) + (q === 4 ? .024 * (c % 2 && c < 40 ? 1 : -.4) : 0); return [Math.sin(a) * (r - .01 + w), y + .012 - .035 * u * u * (1 + .8 * Math.cos(a * 2)) + .02 * u * Math.sin(a * 3), Math.cos(a) * (r - .01 + w)]; }, weave, cap);
    }
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const cx = x - .01, cy = y - .3, cz = z + .02, rim = 0x7f8a90;
      s.loft([[cy - .12, .001, .001, cx, cz], [cy - .119, .118, .118, cx, cz], [cy + .02, .112, .112, cx, cz], [cy + .1, .1, .1, cx, cz], [cy + .13, .075, .075, cx, cz]], ZINC, hand, { seg: 22, sub: 1 }); for (const v of [-.105, .0, .095]) s.loft([[cy + v, .122 - (v > .05 ? .016 : 0), .122 - (v > .05 ? .016 : 0), cx, cz], [cy + v + .014, .122 - (v > .05 ? .018 : 0), .122 - (v > .05 ? .018 : 0), cx, cz]], rim, hand, { seg: 20, sub: 1 });
      s.tube([[cx + .08, cy + .1, cz - .02], [cx + .06, y - .09, cz], [x, y - .075, cz + .01], [cx - .07, y - .11, cz + .02], [cx - .08, cy + .11, cz + .03]], .0155, rim, hand, { seg: 7, rows: 14 }); s.tube([[cx + .1, cy + .06, cz - .03], [cx + .19, cy + .03, cz - .05], [cx + .17, cy - .07, cz - .05], [cx + .11, cy - .09, cz - .03]], .013, rim, hand, { seg: 6 });
      s.tube([[cx - .08, cy - .07, cz + .05], [cx - .19, cy + .03, cz + .12], [cx - .25, cy + .13, cz + .165]], (u) => .034 - .014 * u, ZINC, hand, { seg: 9, rows: 5 }); s.rod([cx - .245, cy + .12, cz + .16], [cx - .29, cy + .165, cz + .195], .024, .058, ZINC, hand, 14); s.rod([cx - .288, cy + .163, cz + .193], [cx - .296, cy + .172, cz + .2], .06, .056, rim, hand, 14);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const cx = x - .005, cy = y - .02, cz = z + .115;
      s.loft([[cy - .12, .001, .001, cx, cz], [cy - .119, .082, .082, cx, cz], [cy + .06, .115, .115, cx, cz]], CLAY, hand, { seg: 20, sub: 1 }); s.loft([[cy + .045, .128, .128, cx, cz], [cy + .1, .133, .133, cx, cz], [cy + .102, .11, .11, cx, cz]], mix(CLAY, 0xe08a58, .4), hand, { seg: 20, sub: 1 }); s.loft([[cy + .085, .112, .112, cx, cz], [cy + .098, .001, .001, cx, cz]], 0x4a2f1c, hand, { seg: 16, sub: 1 });
      s.tube([[cx, cy + .09, cz], [cx + .012, cy + .2, cz], [cx, cy + .32, cz + .01]], .012, 0x4a8f3c, hand, { seg: 6 });
      for (const k of [-1, 1]) s.tube([[cx, cy + .1, cz], [cx + k * .07, cy + .19, cz + .02], [cx + k * .15, cy + .2, cz + .03]], (u) => .038 * Math.sin((.08 + .9 * u) * Math.PI) + .003, k < 0 ? 0x5aa347 : 0x4a8f3c, hand, { seg: 7, rows: 7, flat: .35 });
      const f: V3 = [cx, cy + .355, cz + .015]; for (let i = 0; i < 8; i++) { const a = i * .7854; s.ball([f[0] + Math.sin(a) * .062, f[1] + Math.cos(a) * .062, f[2]], [.026, .046, .015], i % 2 ? 0xf08fb4 : 0xe87aa6, hand, { turn: [0, 0, -a], seg: 8 }); } s.ball([f[0], f[1], f[2] + .012], [.033, .033, .022], GOLD, hand, { seg: 10 });
    });
    b.extras(.36, .25);
    return b;
  },
  // Dà da bere al fiore, che ringrazia.
  habit(f, t, k) { move(f.hands[0], [-.16, 1.32, .4], k); move(f.poles[0], [-1, -.3, 0], k); f.wrists[0] = [.0, 0, .55 * k]; f.grip[0] = 1; push(f.hands[1], [.04, -.06 + .015 * Math.sin(t * 6), .04], k); push(f.head, [.12, .22, .06], k); f.face[0] += .2 * k; },
  // Camminata paesana, stivali larghi e vaso stretto.
  walk(f, p) { push(f.turn, [0, 0, .07 * Math.sin(p)]); f.grip[0] = .9; push(f.wrists[0], [.12 * Math.sin(p), 0, 0]); push(f.hands[1], [0, .015 * Math.sin(p * 2), 0]); push(f.head, [0, .05 * Math.sin(p), -.05 * Math.sin(p)]); },
  acts: {
    // Alza il fiore come un trofeo.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 5)); f.hips[1] += .1 * h * w; f.feet.forEach((q, i) => { q[1] += (.1 + (i === (Math.sin(t * 5) > 0 ? 1 : 0) ? .1 : 0)) * h * w; }); move(f.hands[1], [.42, 1.3 + .04 * h, .22]); move(f.poles[1], [1, -.5, 0]); push(f.hands[0], [-.06, .1 * h, 0]); push(f.head, [-.1, .16, .06 * Math.sin(t * 5)]); },
    collect(f, t) { push(f.hands[1], [-.08, .06, .06]); push(f.head, [.16 + .04 * Math.sin(t * 6), .22, .04]); f.hips[1] += .02 * Math.abs(Math.sin(t * 6)); },
    // Annaffia le fondamenta.
    build(f, t) { move(f.hands[0], [-.3, 1.08, .4]); f.grip[0] = 1; f.wrists[0] = [.15 * Math.sin(t * 5), 0, .5]; push(f.chest, [.14, -.14 + .1 * Math.sin(t * 5), 0]); push(f.head, [.08, -.12, 0]); },
    surprise(f) { push(f.hands[0], [-.08, .16, .04]); push(f.hands[1], [-.05, .1, 0]); push(f.chest, [-.14, 0, 0]); },
    // Si consola con il fiore.
    defeat(f) { move(f.hands[1], [.22, .98, .36]); push(f.head, [.06, .22, .08]); },
  },
};
