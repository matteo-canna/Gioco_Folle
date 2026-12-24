import { Body, GOLD, INK, PATENT, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { BROLLY, LOW, bow, buttons, carry, coat, glasses, hair, moustache, sash, shirt, topHat } from './wardrobe';

const GREEN = 0x17794a, STACHE = 0x8a5a34, GREY = 0x77706a, SACK = 0xd3b07c, SASH = 0x2456b8;

export const banchiere: CastDef = {
  tempo: .9, free: 1, mood: { open: .6, joy: 1 },
  gait: { beat: .8, stride: .17, lift: .09, bounce: .035, sway: .06, lean: -.05, crouch: .015, width: .14, swing: .06 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .62, waist: .82, chest: .89, shoulder: [.268, 1.13], arm: .25, fore: .225, legs: .122, head: 1.585, neck: 1.215,
      skull: skull(.345, .365, 1.06), skin: 0xf3b48c, shade: 0xdb8e69, mouth: .215,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.46, 1.07, .2] : LOW[0], holds ? [.44, 1.0, .27] : LOW[1]],
      poles: [[-1, -.7, -.2], [1, -.6, -.3]], lean: -.05,
    }, look, detail);
    const { s, chest } = b, green = b.coat ?? GREEN, dark = mix(green, 0x061a14, .42), vest = mix(green, 0x062a1c, .18);
    const belly = new Form([[.56, .24, .22], [.68, .278, .262, 0, .012], [.82, .29, .278, 0, .02], [.96, .277, .243, 0, .012], [1.08, .262, .205], [1.16, .22, .17], [1.225, .125, .12]], 2.25);
    s.loft(belly, vest, b.skirt, { seg: 26, caps: true });
    b.neck(.115);
    shirt(b, belly, WHITE, .99, 1.225, .1);
    buttons(b, belly, 0, [.72, .8, .88, .95], GOLD, .017);
    const outer = new Form(belly.rings.map(([y, x, z, cx, cz]) => [y, x + .02, z + .02, cx, cz] as const), 2.25);
    const tails = new Form([[.3, .25, .25], ...outer.rings], 2.25);
    coat(b, tails, green, dark, {
      top: 1.2, gap: (y) => y < .82 ? .62 + (.82 - y) * 1.9 : .62 - (y - .82) * .25,
      hem: (a) => .72 - .4 * Math.max(0, -Math.cos(a)) ** .7, lapel: { lo: .84, hi: 1.185, w: .62, col: PATENT },
    });
    buttons(b, outer, -.2, [.84], GOLD, .022, .022); buttons(b, outer, .2, [.84], GOLD, .022, .022);
    s.box([.165, 1.1, outer.front(.165, 1.1) + .008], [.06, .03, .012], WHITE, chest, [0, .4, .2], 4);
    sash(b, outer, [GOLD, SASH, SASH, SASH, SASH, GOLD], [-.18, 1.17], [.25, .76], .1, .034);
    bow(b, belly, INK, 1.195, 1.1);
    for (const i of [0, 1] as const) {
      b.leg(i, (_r, c) => c % 4 ? 0x33353d : 0x70737d, [.118, .108, .108, .12, .135], .1);
      b.shoe(i, PATENT, 0x0c0c12, { w: .1, l: .175, h: .088 });
      b.armTube(i, green, [.088, .088, .092, .104, .11], { from: .07, seg: 14 });
      b.armTube(i, WHITE, [.082, .08], { from: .03, to: .1, sub: 1 });
      b.fist(i, 0xf7f7f5, { size: 1.08 });
    }
    b.face({ iris: 0x5a3a22, hair: 0x6f5a48, eye: [.052, .056], gap: .13, nose: [.058, .05, .062], noseTint: 0xe8906a, brow: .024, browTilt: -.02, mouth: .085, blush: 0xe8856a, ears: 1.05, lash: 0x3a2a26 });
    hair(b, GREY, { front: .27, side: -.05, back: -.18 });
    moustache(b, STACHE, { w: .2, r: .044, curl: .055 });
    glasses(b, GOLD, { r: .084, wire: .011 });
    if (b.hat === 'own') topHat(b, PATENT, 0xc99524, .33);
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const seam = mix(SACK, 0x5a3a18, .35), cy = y - .33, zz = z + .03;
      s.loft([[cy - .2, .06, .06, x, zz], [cy - .175, .15, .14, x, zz], [cy - .06, .2, .185, x, zz], [cy + .06, .165, .155, x, zz], [cy + .16, .085, .08, x, zz], [cy + .215, .048, .048, x, zz]], (_r, c) => c % 6 ? SACK : mix(SACK, seam, .4), hand, { seg: 24, sub: 2, caps: true });
      s.loft([[y - .06, .045, .045, x, zz], [y + .03, .075, .07, x, zz], [y + .075, .1, .09, x, zz]], (_r, c) => c % 3 ? SACK : seam, hand, { seg: 15 });
      s.tube([0, 1, 2, 3, 4, 5].map((i) => [x + .053 * Math.sin(i * 1.047), y - .1, zz + .053 * Math.cos(i * 1.047)] as V3), .012, 0x7a5326, hand, { closed: true, rows: 14, seg: 5 });
      const q = (u: number, v: number): V3 => [x + u, cy - .05 + v, zz + .19 - 1.9 * u * u - 1.2 * v * v];
      for (const line of [[[-.02, -.09], [-.012, 0], [-.01, .085], [.055, .085]], [[-.045, .012], [0, .018], [.045, .018]], [[-.02, -.085], [-.05, -.085]]]) s.tube(line.map(([u, v]) => q(u, v)), .013, 0x4a3218, hand, { seg: 5 });
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const turn: V3 = [-.12, -.28, -.16];
      s.box([x - .045, y + .05, z + .05], [.27, .36, .03], 0x8e2f2a, hand, turn, 9);
      s.box([x - .05, y + .045, z + .073], [.235, .31, .022], 0xf4ecd6, hand, turn, 9);
      s.box([x - .02, y + .215, z + .08], [.12, .045, .04], 0xa9b1b8, hand, turn, 5);
      for (let i = 0; i < 6; i++) s.box([x - .036 - i * .0055, y + .15 - i * .04, z + .083 + i * .003], [.18, .007, .006], i ? 0x9a8f78 : 0x3a3a44, hand, turn, 5);
      s.box([x - .02, y + .045, z + .087], [.007, .2, .006], 0x9a8f78, hand, turn, 5);
    });
    b.extras(.365, .26);
    return b;
  },
  // Soppesa il sacco e ascolta le monete.
  habit(f, t, k) {
    const h = Math.abs(Math.sin(t * 4.4));
    push(f.hands[0], [.02, .02 + .1 * h, .05], k); f.grip[0] = k; push(f.head, [.04, -.4, .1 * Math.sin(t * 4.4)], k); push(f.chest, [-.03, -.08, 0], k);
    f.face[2] = lerp(f.face[2], .025, k); f.face[7] = 0;
  },
  // Pancia avanti e passi corti, da padrone di casa.
  walk(f, p) {
    f.grip = [.9, .5];
    push(f.chest, [-.05, .06 * Math.sin(p), .05 * Math.sin(p)]); push(f.hands[0], [0, .02 * Math.sin(p * 2), 0]); push(f.head, [-.02, 0, -.05 * Math.sin(p)]);
  },
  acts: {
    // Solleva il sacco e piroetta sulla pancia.
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 5));
      f.hips[1] += .1 * h * w; f.feet.forEach((q) => { q[1] += .1 * h * w; }); push(f.turn, [0, .5 * Math.sin(t * 2.5), .06 * Math.sin(t * 5)]);
      move(f.hands[0], [-.4, 1.38 + .05 * h, .22]); move(f.poles[0], [-1, -.4, 0]); f.grip[0] = 1; push(f.hands[1], [.02, .14 * h, 0]); push(f.head, [-.14, 0, 0]);
    },
    collect(f, t) { f.grip[0] = 1; push(f.hands[0], [.03 * Math.sin(t * 22), .1 + .05 * Math.abs(Math.sin(t * 11)), .06]); push(f.head, [0, -.32, .08]); f.hips[1] += .025 * Math.abs(Math.sin(t * 11)); },
    // Mostra il conto riga per riga.
    build(f, t) { move(f.hands[1], [.27, 1.12, .4]); f.grip[1] = 1; push(f.wrists[1], [.12 * Math.sin(t * 9), 0, 0]); push(f.head, [.12 + .06 * Math.sin(t * 9), .24, 0]); },
    surprise(f) { push(f.hands[0], [-.04, .1, 0]); f.grip[0] = 1; push(f.chest, [-.16, 0, 0]); push(f.hands[1], [.06, .12, 0]); },
    // Abbraccia il sacco.
    defeat(f) { move(f.hands[0], [-.17, 1.04, .37]); f.grip[0] = .6; },
  },
};
