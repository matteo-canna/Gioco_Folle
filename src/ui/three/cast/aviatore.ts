import { Body, GLASS, GOLD, STEEL, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, gloss, type V3 } from './sculpt';
import { BROLLY, LOW, around, bootLeg, carry, glasses, hair } from './wardrobe';

const HIDE = gloss(0x7b4a2c), HELM = gloss(0x8a5230), FLEECE = 0xe9d8b0, KHAKI = 0xb59a6c, GLOVE = 0x67422c;

export const aviatore: CastDef = {
  tempo: 1.06, free: 1, grip: [0, 1], mood: { open: .7 },
  gait: { beat: 1.08, stride: .25, lift: .15, bounce: .045, sway: .03, lean: .17, crouch: .02, width: .12, swing: 0 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .7, waist: .88, chest: .94, shoulder: [.262, 1.18], arm: .255, fore: .24, legs: .122, head: 1.62, neck: 1.265,
      skull: skull(.325, .37, .98), skin: 0xf4b990, shade: 0xd8926c, mouth: .2,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.33, 1.0, .33] : LOW[0], holds ? [.44, 1.06, .29] : LOW[1]],
      poles: [[-1, -.5, -.3], [1, -.6, -.6]], lean: -.03, feet: [[-.17, 0, .03], [.17, 0, 0]],
    }, look, detail);
    const { s, chest, torso, head, cap } = b, hide = b.coat ?? HIDE, dark = mix(hide, 0x1e0c04, .42);
    const jacket = new Form([[.7, .25, .208], [.76, .274, .228], [.87, .278, .23, 0, .006], [1.0, .28, .224, 0, .008], [1.12, .27, .195], [1.2, .215, .165], [1.265, .13, .122]], 2.35);
    s.loft(jacket, hide, b.skirt, { seg: 28, caps: true }); s.loft([[.675, .256, .214], [.755, .264, .22]], (_r, c) => c % 2 ? dark : mix(dark, hide, .35), b.skirt, { seg: 48, sub: 1 });
    b.neck(.108);
    // Sciarpa di seta e collo di montone
    s.ball([0, 1.235, .115], [.105, .1, .07], WHITE, chest, { seg: 12 }); for (const k of [-1, 1]) s.tube([[k * .07, 1.275, .15], [k * .02, 1.22, .19], [-k * .01, 1.15, .19]], (u) => .026 * (1 - u * .5), 0xe9ebf0, chest, { seg: 6 });
    for (let i = 0; i < 17; i++) { const a = .5 + (Math.PI * 2 - 1) * i / 16, front = Math.max(0, Math.cos(a)); s.ball([Math.sin(a) * (.178 + .02 * front), 1.262 - .1 * front, Math.cos(a) * .165 + .03 * front], [.062, .05 + .018 * front, .056], i % 2 ? FLEECE : 0xf3e6c4, chest, { seg: 8 }); }
    s.seam([[.01, .7], [.01, .9], [.008, 1.1]], jacket, .009, STEEL, torso, .005);
    s.ball([.14, 1.06, jacket.front(.14, 1.06) + .008], [.02, .02, .012], GOLD, chest, { seg: 8 }); for (const k of [-1, 1]) for (const q of [0, 1]) s.tube([[.14 + k * .015, 1.06 - q * .012, jacket.front(.14, 1.06) + .01], [.14 + k * (.075 - q * .02), 1.07 - q * .02, jacket.front(.14 + k * .07, 1.06) + .006]], (u) => .011 * (1.1 - u), GOLD, chest, { seg: 6, rows: 2 });
    for (const k of [-1, 1]) s.seam([[k * .11, .84], [k * .19, .92]], jacket, .011, dark, torso, .004);
    for (const i of [0, 1] as const) {
      const k = i ? 1 : -1, x = k * b.b.legs; b.leg(i, KHAKI, [.104, .112, .13, .13, .136], .2);
      s.box([x + k * .115, .5, 0], [.05, .13, .13], mix(KHAKI, 0xffffff, .08), b.trouser(i), undefined, 5); s.box([x + k * .122, .545, 0], [.05, .045, .14], mix(KHAKI, 0x4a3a1c, .2), b.trouser(i), undefined, 5);
      bootLeg(b, i, 0x6f4326, .27, .112, 3); b.shoe(i, 0x7d4d2c, 0x2a180e, { w: .112, l: .19, h: .104, toe: 0x8d5a36 });
      b.armTube(i, hide, [.094, .1, .105, .112, .114], { from: .1, seg: 14 }); b.armTube(i, FLEECE, [.096, .096], { from: .06, to: .13, sub: 1 });
      b.fist(i, GLOVE, { size: 1.12, thumb: i === 1, cuff: mix(GLOVE, 0x20100a, .3) });
    }
    b.face({ iris: 0x3f72a8, hair: 0x5a3622, eye: [.056, .064], gap: .125, nose: [.045, .04, .058], noseTint: 0xeda57e, brow: .019, browTilt: -.02, mouth: .1, blush: 0xee9878, ears: .9, lash: 0x2a1812 });
    if (b.hat === 'own') {
      // Cuffia di cuoio con paraorecchi e cinturino
      const seam = mix(HELM, 0x2a1206, .35);
      b.shell((a) => { const q = Math.abs(a); return q < .85 ? .185 : q < 1.2 ? .185 - 1.05 * (q - .85) : q < 1.95 ? -.26 : -.2; }, null, (_a, v) => .036 + .01 * Math.sin(v * Math.PI), (_r, c) => c % 12 === 0 ? seam : HELM, head, { seg: 36, rows: 9 });
      s.tube([[0, 1.81, .335], [0, 1.95, .23], [0, 2.03, 0], [0, 1.94, -.26], [0, 1.72, -.375]], .011, seam, head, { seg: 6, rows: 18 });
      for (const k of [-1, 1]) { s.ball([k * .355, 1.6, .02], [.04, .088, .088], HELM, head, { seg: 12 }); s.ball([k * .385, 1.6, .02], [.022, .05, .05], seam, head, { seg: 10 }); s.tube([[k * .362, 1.56, .05], [k * .345, 1.43, .1], [k * .315, 1.33, .13]], (u) => .024 - .007 * u, HELM, head, { seg: 7 }); s.ball([k * .352, 1.4, .118], [.018, .02, .014], GOLD, head, { seg: 7 }); }
      const y = b.b.head + .255; s.tube(around(20, (a) => [Math.sin(a) * .335, y - .03 + .03 * Math.cos(a), Math.cos(a) * .335]), .02, 0x2c1c14, cap, { closed: true, rows: 34, seg: 6, flat: 1.5 });
      glasses(b, gloss(0x4a3526), { q: .25, r: .098, lift: .085, wire: .021, lens: GLASS, strap: 1, bone: cap });
    } else hair(b, 0x5a3622, { front: .21, wave: .03 });
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      // Mappa a fisarmonica: mare, coste e rotta segnata
      const w = .46, h = .3, cx = x + .15, cy = y + .035, cz = z + .08, zig = (u: number) => .028 * Math.abs(((u * 4 + 100) % 2) - 1);
      const land = (u: number, v: number) => Math.sin(u * 7 + 1) + Math.cos(v * 8 + u * 5) + .6 * Math.sin(v * 13);
      s.grid(12, 16, (r, c) => { const u = c / 16, v = r / 12; return [cx + (u - .5) * w, cy + (v - .5) * h + .05 * (u - .5), cz + zig(u) + .06 * (u - .5)]; }, (r, c) => { const u = c / 16, v = r / 12; return r === 0 || r === 11 || c === 0 || c === 15 ? 0xe6d3a2 : land(u, v) > .75 ? 0x9fbf7c : land(u, v) > .25 ? 0xd9d29a : land(u, v) > -.7 ? 0xe6d3a2 : 0x7fb6cf; }, hand);
      s.tube([[-.17, -.08], [-.08, .02], [.02, -.02], [.09, .07], [.17, .06]].map(([u, v]) => [cx + u, cy + v + .1 * u, cz + zig(u / w + .5) + .13 * u + .006] as V3), .0055, 0xc8433c, hand, { seg: 5, rows: 14 });
    });
    b.extras(.37, .22, .235);
    return b;
  },
  // Studia la rotta, poi pollice in su.
  habit(f, t, k) { const read = Math.sin(t * 1.7) > 0 ? 1 : 0; push(f.head, read ? [.2, -.26 + .08 * Math.sin(t * 5), 0] : [-.08, .12, .06], k); push(f.hands[0], read ? [.03, .06, .02] : [0, 0, 0], k); push(f.hands[1], read ? [0, -.14, 0] : [.0, .08 + .03 * Math.sin(t * 9), .06], k); f.face[1] = lerp(f.face[1], read ? .1 : .9, k); },
  // Fa l'aeroplano: braccia aperte e virate.
  walk(f, p) { const bank = .24 * Math.sin(p * .5); push(f.turn, [0, 0, bank * .5]); push(f.chest, [0, 0, bank * .5]); f.hands = [[-.68, 1.14 - .05 * Math.sin(p * .5), .06], [.68, 1.14 + .05 * Math.sin(p * .5), .06]]; f.poles = [[-.2, 0, -1], [.2, 0, -1]]; push(f.head, [0, 0, -bank * .6]); },
  acts: {
    // Gran volta sul posto.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 5.4)); f.hips[1] += .16 * h * w; f.feet.forEach((q) => { q[1] += .16 * h * w; q[3] += .4 * h; q[2] -= .1 * h; }); move(f.hands[1], [.44, 1.44 + .06 * h, .2]); f.grip[1] = 1; push(f.hands[0], [-.1, .14 * h, -.04]); push(f.turn, [0, .3 * Math.sin(t * 2.7), .08 * Math.sin(t * 5.4)]); push(f.head, [-.12, 0, 0]); },
    collect(f, t) { move(f.hands[1], [.4, 1.26 + .05 * Math.abs(Math.sin(t * 9)), .34]); f.grip[1] = 1; push(f.head, [.06 * Math.sin(t * 9), .12, .06]); f.hips[1] += .03 * Math.abs(Math.sin(t * 9)); },
    // Segna il punto sulla mappa.
    build(f, t) { move(f.hands[1], [.05 + .1 * Math.sin(t * 4), 1.05, .5]); move(f.poles[1], [1, -.4, 0]); push(f.head, [.2, -.14, 0]); push(f.chest, [.06, -.1, 0]); f.face[1] = 0; },
    surprise(f) { move(f.hands[1], [.46, 1.38, .16]); push(f.hands[0], [-.04, .14, 0]); push(f.chest, [-.17, 0, 0]); },
    defeat(f) { move(f.hands[1], [.2, .94, .35]); push(f.hands[0], [.04, -.06, .02]); push(f.head, [.06, -.12, 0]); },
  },
};
