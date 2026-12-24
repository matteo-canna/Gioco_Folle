import { Body, GLASS, GOLD, STEEL, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, gloss, type Paint, type V3 } from './sculpt';
import { BROLLY, LOW, belt, bootLeg, brim, carry, hair } from './wardrobe';

const SUIT = 0xcf3328, LIME = 0xe2de4e, SILVER = 0xdfe3e4, HELMET = gloss(0xc92a24), HOSE = 0xcdb17c;

export const pompiere: CastDef = {
  tempo: .98, free: 0, mood: { frown: .35 },
  gait: { beat: 1.0, stride: .27, lift: .17, bounce: .04, sway: .045, lean: .16, crouch: .05, width: .15, swing: .1 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .68, waist: .87, chest: .94, shoulder: [.292, 1.18], arm: .25, fore: .235, legs: .13, head: 1.62, neck: 1.265,
      skull: skull(.325, .37, 1.1), skin: 0xeeae84, shade: 0xcf8860, mouth: .2,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.46, .98, .24] : LOW[0], holds ? [.43, .92, .22] : LOW[1]],
      poles: [[-1, -.5, -.3], [1, -.3, -.5]], feet: [[-.175, 0, .03], [.175, 0, 0]],
    }, look, detail);
    const { s, chest, torso, hips, cap } = b, red = b.coat ?? SUIT, dark = mix(red, 0x2a0606, .42);
    const tape = (lo: number, hi: number): Paint => (_r, _c, _x, y) => y < lo || y > hi ? LIME : SILVER;
    const jacket = new Form([[.54, .295, .24], [.68, .29, .24], [.84, .275, .228, 0, .006], [1.0, .29, .232, 0, .008], [1.12, .295, .205], [1.2, .23, .17], [1.27, .14, .13]], 2.4);
    s.loft(jacket, red, b.skirt, { seg: 28, caps: true }); b.neck(.112);
    const band = (y: number, h: number) => s.loft(new Form([0, .34, .66, 1].map((v) => { const yy = y - h / 2 + h * v, [, x, z, cx, cz] = jacket.level(yy); return [yy, x + .007, z + .007, cx, cz] as const; }), 2.4), (r) => r === 1 ? SILVER : LIME, b.skirt, { seg: 28, sub: 1 });
    band(.62, .07); band(1.0, .07); s.seam([[0, .55], [0, .8], [0, 1.0], [0, 1.2]], jacket, .008, dark, torso, .006);
    s.loft([[1.2, .175, .165], [1.28, .155, .15], [1.35, .165, .16]], red, chest, { from: .22, to: Math.PI * 2 - .22, seg: 22 }); s.loft([[1.21, .168, .158], [1.35, .157, .152]], dark, chest, { from: .22, to: Math.PI * 2 - .22, seg: 18, sub: 1 });
    belt(b, jacket, 0x23252d, .8, .06, STEEL, .016); for (const k of [-1, 1]) { s.box([k * .19, .76, .19], [.085, .12, .065], 0x5f3d28, hips, [0, k * .6, 0], 4.5); s.box([k * .192, .795, .197], [.09, .045, .068], 0x442a1c, hips, [0, k * .6, 0], 4.5); }
    // Bombola e spallacci
    if (!b.cloaked) { s.rod([0, .82, -.31], [0, 1.18, -.31], .085, .085, 0x3b3f49, chest, 14); s.ball([0, 1.18, -.31], [.085, .06, .085], 0x3b3f49, chest); s.ball([0, .82, -.31], [.085, .05, .085], 0x3b3f49, chest); s.rod([0, 1.22, -.31], [0, 1.27, -.31], .03, .03, STEEL, chest, 9); s.rod([0, .98, -.31], [0, 1.02, -.31], .09, .09, LIME, chest, 14); }
    for (const k of [-1, 1]) s.tube([[k * .17, .84, jacket.front(.17, .84) + .014], [k * .185, 1.02, jacket.front(.185, 1.02) + .018], [k * .178, 1.16, .17], [k * .165, 1.265, .02], [k * .13, 1.17, -.2]], .026, 0x23252d, chest, { seg: 7, rows: 16 });
    s.ball([.185, 1.08, .235], [.05, .05, .024], STEEL, chest); s.ball([.185, 1.08, .252], [.034, .034, .014], GLASS, chest, { seg: 9 });
    for (const i of [0, 1] as const) {
      const x = (i ? 1 : -1) * b.b.legs; b.leg(i, red, [.128, .126, .124, .134, .144], .15);
      s.loft([[.2, .136, .142, x], [.222, .136, .142, x], [.25, .135, .141, x], [.272, .134, .14, x]], tape(.222, .25), b.trouser(i), { seg: 14, sub: 1 });
      s.box([x, .4, .118], [.12, .13, .04], 0x34363e, b.trouser(i), undefined, 5);
      bootLeg(b, i, 0x2b2d35, .16, .11); b.shoe(i, 0x2b2d35, 0x141519, { w: .115, l: .19, h: .105, toe: gloss(0xe0b02e) });
      b.armTube(i, red, [.098, .1, .106, .118, .122], { from: .08, seg: 14 }); b.armTube(i, (r) => r === 1 ? SILVER : LIME, [.108, .109, .11, .111], { from: .22, to: .36, sub: 1, seg: 14 }); b.armTube(i, (r) => r === 1 ? SILVER : LIME, [.12, .122, .123, .124], { from: .62, to: .74, sub: 1, seg: 14 });
      b.fist(i, 0x33353d, { size: 1.18, cuff: 0x202228 });
    }
    b.face({ iris: 0x5e3a1e, hair: 0x33211a, eye: [.052, .057], gap: .122, nose: [.05, .043, .062], brow: .023, browTilt: .08, mouth: .082, ears: 1, lash: 0x241510 });
    if (b.hat === 'own') {
      // Elmo con cresta, scudo d'oro e paranuca
      const y = b.b.head + .185, r = .365;
      s.loft([[y - .02, r, r + .005], [y + .08, r * .985, r], [y + .19, r * .82, r * .86], [y + .27, r * .48, r * .54], [y + .3, .001, .001]], HELMET, cap, { seg: 26 });
      brim(b, y, r - .01, r - .01, (a) => .075 + .14 * Math.max(0, -Math.cos(a)) ** 1.4 + .02 * Math.max(0, Math.cos(a)), (a) => -.03 * Math.max(0, Math.cos(a)) - .11 * Math.max(0, -Math.cos(a)), HELMET);
      s.tube([[0, y + .17, .335], [0, y + .285, .2], [0, y + .345, 0], [0, y + .29, -.2], [0, y + .1, -.36]], (u) => .02 + .016 * Math.sin(u * Math.PI), HELMET, cap, { seg: 8, rows: 16 });
      s.box([0, y + .13, .372], [.16, .19, .024], GOLD, cap, [-.24, 0, 0], 3.2); s.ball([0, y + .13, .388], [.05, .056, .014], 0xd89820, cap, { turn: [-.24, 0, 0] }); s.ball([0, y + .13, .398], [.028, .034, .01], 0xffe290, cap, { turn: [-.24, 0, 0], seg: 8 });
      for (const k of [-1, 1]) s.box([k * .27, y + .13, .255], [.06, .06, .012], LIME, cap, [-.2, k * .8, 0], 7);
      b.shell((a) => Math.abs(a) < 1.6 ? -.1 : -.33, () => .2, (a, v) => .034 + .05 * (1 - v) * Math.max(0, -Math.cos(a) + .25), 0x3a3c45, b.head, { from: 1.12, to: Math.PI * 2 - 1.12, seg: 24, rows: 5 });
      s.tube([[-.315, 1.55, .12], [-.2, 1.32, .2], [0, 1.255, .235], [.2, 1.32, .2], [.315, 1.55, .12]], .011, 0x23252d, b.head, { seg: 5, rows: 16 });
    } else hair(b, 0x3f2a20, { front: .21 });
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const p = (u: number, w = 0, d = 0): V3 => [x - u * .24 + w, y - .03 + u + w * .24, z + .08 + u * .05 + d];
      s.tube([p(-.34), p(-.27), p(0), p(.36)], (u) => .024 + .008 * (1 - Math.min(1, u * 5)), (r) => r < 5 ? 0xb52a22 : 0xb27a3c, hand, { seg: 9, rows: 14, flat: .8 });
      s.box(p(.33, .02), [.13, .1, .06], gloss(0xc22d26), hand, [0, 0, .24], 5); s.box(p(.33, .11), [.09, .06, .04], gloss(0xc22d26), hand, [0, 0, .24], 4);
      // Lama ad arco
      s.grid(5, 6, (r, c) => { const v = r / 5 * 2 - 1, u = c / 6, w = -.04 - .15 * u - .03 * u * (1 - v * v); return p(.33 + v * (.045 + .085 * u ** 1.3), w, .024 * (1 - u)); }, (_r, c) => c > 3 ? 0xe8ecef : 0xc22d26, hand);
      s.grid(5, 6, (r, c) => { const v = r / 5 * 2 - 1, u = c / 6; return p(.33 + v * (.045 + .085 * u ** 1.3), -.04 - .15 * u - .03 * u * (1 - v * v), -.024 * (1 - u)); }, (_r, c) => c > 3 ? 0xe8ecef : 0xc22d26, hand);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      for (const [r, dz, dx] of [[.125, .02, 0], [.135, .055, .012], [.12, .09, -.006], [.13, -.012, .01]] as const) s.tube(Array.from({ length: 12 }, (_, i) => [x + .02 + dx + r * .92 * Math.sin(i * .5236), y - .17 + r * 1.1 * Math.cos(i * .5236), z + dz + .02 * Math.sin(i * .5236)] as V3), .0215, dz === .055 ? mix(HOSE, 0x6a4a1c, .22) : HOSE, hand, { closed: true, rows: 22, seg: 7 });
      s.tube([[x + .13, y - .17, z + .06], [x + .17, y - .27, z + .07], [x + .17, y - .36, z + .06]], .0205, HOSE, hand, { seg: 7 }); s.rod([x + .17, y - .35, z + .06], [x + .175, y - .43, z + .058], .031, .025, STEEL, hand, 10); s.rod([x + .175, y - .43, z + .058], [x + .178, y - .46, z + .057], .034, .034, 0x7d868e, hand, 10);
    });
    b.extras(.37, .25);
    return b;
  },
  // Scruta il fumo e bilancia l'ascia.
  habit(f, t, k) { push(f.hands[0], [.03, .12 + .04 * Math.sin(t * 5), .06], k); push(f.wrists[0], [.25 * Math.sin(t * 5), 0, 0], k); push(f.head, [-.17, -.3 + .2 * Math.sin(t * 1.5), 0], k); f.face[3] = lerp(f.face[3], .8, k); },
  // Corsa d'intervento, ascia pronta al petto.
  walk(f, p) { move(f.hands[0], [-.26, 1.0 + .03 * Math.sin(p * 2), .35]); f.wrists[0] = [0, 0, -.35]; f.grip[0] = .8; push(f.hands[1], [0, .02 * Math.sin(p * 2), 0]); f.face[3] = .7; push(f.head, [0, .06 * Math.sin(p), 0]); },
  acts: {
    // Fuoco spento: ascia al cielo.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 5)); f.hips[1] += .1 * h * w; f.feet[1][1] += .1 * h * w; f.feet[0][1] += .24 * h * w; move(f.hands[0], [-.46, 1.38 + .06 * h, .16]); move(f.poles[0], [-1, -.5, 0]); f.grip[0] = 1; push(f.hands[1], [.03, .12 * h, 0]); push(f.head, [-.14, 0, 0]); push(f.chest, [-.06, .1 * Math.sin(t * 5), 0]); },
    collect(f, t) { push(f.hands[1], [-.02, .12 + .04 * Math.sin(t * 10), .08]); push(f.head, [.1, .25, 0]); push(f.chest, [0, .1, 0]); f.hips[1] += .02 * Math.abs(Math.sin(t * 10)); },
    // Colpi d'ascia larghi.
    build(f, t) { const u = (t * 2) % 1, k = u < .6 ? Math.sin(u / .6 * Math.PI / 2) : Math.cos(Math.min(1, (u - .6) / .16) * Math.PI / 2); move(f.hands[0], [lerp(-.12, -.42, k), lerp(.88, 1.42, k), lerp(.45, .12, k)]); f.wrists[0] = [lerp(.7, -.3, k), 0, 0]; push(f.chest, [lerp(.28, -.06, k), lerp(.18, -.3, k), 0]); f.face[3] = .9; },
    surprise(f) { push(f.hands[0], [-.03, .2, 0]); f.grip[0] = 1; push(f.hands[1], [.05, .1, 0]); push(f.chest, [-.13, 0, 0]); },
    defeat(f) { move(f.hands[0], [-.36, .82, .32]); f.grip[0] = .4; push(f.head, [-.08, 0, -.06]); },
  },
};
