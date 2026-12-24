import { Body, GOLD, INK, PATENT, STEEL, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { BROLLY, LOW, belt, buttons, carry, collar, hair, peaked, pocket } from './wardrobe';

const NAVY = 0x27457f, HAIR = 0x5a3520;

export const poliziotto: CastDef = {
  tempo: 1.03, free: 1, mood: { frown: .75 },
  gait: { beat: .95, stride: .25, lift: .2, bounce: .025, sway: .015, lean: 0, crouch: 0, width: .115, swing: .24 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .7, waist: .88, chest: .95, shoulder: [.285, 1.19], arm: .255, fore: .235, legs: .118, head: 1.63, neck: 1.275,
      skull: skull(.33, .37, 1.13), skin: 0xf0b083, shade: 0xd48a60, mouth: .205,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.44, .84, .2] : LOW[0], holds ? [.2, 1.3, .44] : LOW[1]],
      poles: [[-1, -.2, -.5], [1, -.55, 0]], wrists: [[0, 0, 0], [0, .5, 0]], feet: [[-.16, 0, .04], [.16, 0, -.01]],
    }, look, detail);
    const { s, chest, torso, hips } = b, blue = b.coat ?? NAVY, dark = mix(blue, 0x0a1230, .42), light = mix(blue, 0xffffff, .035);
    const tunic = new Form([[.6, .27, .212], [.72, .262, .208], [.85, .245, .196, 0, .008], [1.0, .275, .22, 0, .012], [1.12, .288, .2], [1.2, .23, .165], [1.27, .13, .122]], 2.4);
    s.loft(tunic, blue, b.skirt, { seg: 28, caps: true });
    b.neck(.112); collar(b, light, 1.285, .112);
    s.seam([[.012, .62], [.012, .8], [.012, 1.0], [.01, 1.22]], tunic, .006, dark, torso, .003);
    buttons(b, tunic, -.012, [.93, 1.02, 1.11, 1.19], GOLD, .016);
    for (const k of [-1, 1]) {
      pocket(b, tunic, k * .145, 1.1, .058, .1, light, dark);
      s.box([k * .275, 1.302, 0], [.17, .028, .11], dark, chest, [0, 0, -k * .32], 5); s.ball([k * .215, 1.325, .02], [.018, .012, .018], GOLD, chest, { seg: 7 });
    }
    s.ball([.145, 1.09, tunic.front(.145, 1.09) + .026], [.046, .054, .014], GOLD, chest, { e: 3, turn: [0, .3, 0] }); s.ball([.145, 1.09, tunic.front(.145, 1.09) + .04], [.022, .026, .008], 0xffe08a, chest, { turn: [0, .3, 0], seg: 8 });
    belt(b, tunic, PATENT, .835, .06);
    for (const [x, z, w, h] of [[-.262, .1, .085, .19], [-.17, .185, .075, .09], [.18, .18, .075, .09], [.265, .08, .07, .1]] as const) { s.box([x, .83 - h * .38, z], [w, h, .07], PATENT, hips, [0, x * 2.6, 0], 4); s.box([x * 1.02, .845, z + .012], [w * 1.06, h * .32, .074], 0x2b2d38, hips, [0, x * 2.6, 0], 4); }
    for (const i of [0, 1] as const) {
      const k = i ? 1 : -1, x = k * b.b.legs;
      b.leg(i, blue, [.108, .104, .106, .118, .13], .1);
      s.tube([[x + k * .108, .13, 0], [x + k * .106, .3, 0], [x + k * .122, .55, 0]], .009, dark, b.trouser(i), { seg: 5 });
      b.shoe(i, PATENT, 0x0a0a10, { w: .1, l: .18, h: .092 });
      b.armTube(i, blue, [.086, .088, .094, .108, .114], { from: .06, seg: 14 });
      b.armTube(i, dark, [.094, .094], { from: .05, to: .13, sub: 1 });
      const sx = k * (b.b.shoulder[0] + .1);
      s.ball([sx, 1.115, .02], [.016, .056, .05], GOLD, b.sleeve(i), { e: 3 }); s.ball([sx + k * .008, 1.115, .02], [.014, .042, .037], dark, b.sleeve(i), { e: 3 });
      b.fist(i, b.b.skin, { size: 1.08 });
    }
    b.face({ iris: 0x5a3015, hair: HAIR, eye: [.052, .056], gap: .122, nose: [.055, .046, .068], brow: .024, browTilt: .12, mouth: .06, ears: 1.08, lash: 0x2a1812 });
    hair(b, HAIR, { front: .24, side: -.06, back: -.15 });
    if (b.hat === 'own') peaked(b, blue, 0x141c36, PATENT, (y, z) => {
      s.ball([0, y, z - .02], [.075, .088, .022], GOLD, b.cap, { e: 2.8, turn: [-.2, 0, 0] }); s.ball([0, y, z - .002], [.045, .054, .014], 0xffdf80, b.cap, { turn: [-.2, 0, 0] });
      for (let i = 0; i < 5; i++) { const a = i * 1.2566; s.rod([0, y, z + .012], [Math.sin(a) * .036, y + Math.cos(a) * .036, z + .008], .012, .003, GOLD, b.cap, 5); }
    });
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const o: V3 = [x, y - .035, z + .075], p = (u: number): V3 => [o[0] + u * .72, o[1] - u * .55, o[2] + u * .42];
      s.tube([p(-.17), p(-.1), p(.1), p(.14), p(.44), p(.47)], (u) => u < .32 ? .025 : u < .42 ? .032 : .033 - .016 * Math.max(0, u - .93) * 14, PATENT, hand, { seg: 10, rows: 16 });
      for (const u of [-.17, .1]) s.rod(p(u - .012), p(u + .012), .036, .036, 0x3b3d48, hand, 10);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      // Fischietto: il beccuccio guarda la bocca.
      s.ball([x - .055, y + .06, z + .06], [.044, .044, .03], STEEL, hand, { turn: [0, .5, 0] });
      s.box([x - .11, y + .085, z + .035], [.09, .032, .036], STEEL, hand, [0, .5, -.05], 5); s.ball([x - .05, y + .1, z + .06], [.016, .008, .014], INK, hand, { seg: 7 });
    });
    b.extras(.37, .2);
    return b;
  },
  // Porta il fischietto alla bocca e fischia due volte.
  habit(f, t, k) {
    const puff = Math.max(0, Math.sin(t * 5));
    move(f.hands[1], [.13, 1.35, .47], k); push(f.head, [-.06 * puff, -.04, .02], k); push(f.chest, [-.07 * puff, 0, 0], k);
    f.face[0] = lerp(f.face[0], .3, k); f.face[3] = lerp(f.face[3], 1, k); f.face[4] = lerp(f.face[4], 1 - .35 * puff, k); push(f.hands[0], [-.02, .05 * puff, 0], k);
  },
  // Marcia: ginocchia alte e braccia tese a tempo.
  walk(f, p) {
    f.hands[1] = [.36, .8 + .06 * Math.abs(Math.cos(p)), .06 + .24 * Math.cos(p)]; f.poles[1] = [1, 0, -.7];
    push(f.chest, [-.04, -.05 * Math.sin(p), 0]); f.grip[0] = .4;
  },
  acts: {
    // Saluto secco, poi il manganello gira nel polso.
    cheer(f, t, w) {
      const h = Math.max(0, Math.sin(t * 6));
      move(f.hands[1], [.27, 1.62, .27]); move(f.poles[1], [1, .1, 0]); f.hips[1] += .05 * h * w; f.wrists[0] = [0, 0, Math.sin(t * 9) * 1.4]; push(f.hands[0], [-.05, .16, .05]); push(f.head, [-.08, 0, 0]);
      f.feet[0][1] += .1 * h * w;
    },
    collect(f, t) { push(f.wrists[0], [0, 0, 1.2 * Math.sin(t * 10)]); push(f.hands[0], [0, .08, .06]); push(f.head, [.1 * Math.sin(t * 10), 0, 0]); f.face[3] = -.2; },
    // Alt: palmo avanti, poi indica dove andare.
    build(f, t) { const k = Math.sin(t * 5) * .5 + .5; move(f.hands[1], [lerp(.3, .62, k), 1.24, lerp(.45, .24, k)]); push(f.chest, [0, .22 * k, 0]); push(f.head, [0, .3 * k, 0]); },
    surprise(f) { move(f.hands[1], [.34, 1.36, .4]); push(f.hands[0], [-.06, .16, .04]); push(f.chest, [-.14, 0, 0]); },
    defeat(f) { move(f.hands[0], [-.3, .8, .32]); push(f.head, [-.1, 0, 0]); },
  },
};
