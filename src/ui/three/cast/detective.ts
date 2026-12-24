import { Body, GLASS, INK, RED, WHITE, mix, skull } from './body';
import { move, push, type CastDef } from './act';
import { Form, gloss, type V3 } from './sculpt';
import { BROLLY, LOW, buttons, carry, coat, fedora, hair, moustache, shirt, tie } from './wardrobe';

const TRENCH = 0xc9a470, HAIR = 0x4a2c1c, CASE = gloss(0x9a4f2c), VEST = 0x8d6c42, METAL = gloss(0x4a4c4a);

export const detective: CastDef = {
  tempo: .96, free: 1,
  gait: { beat: .9, stride: .19, lift: .07, bounce: .02, sway: .025, lean: .13, crouch: .035, width: .095, swing: .1 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .71, waist: .88, chest: .95, shoulder: [.25, 1.18], arm: .255, fore: .235, legs: .112, head: 1.63, neck: 1.265,
      skull: skull(.325, .365, 1.02), skin: 0xf0b48a, shade: 0xd18d66, mouth: .22,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.43, .83, .08] : LOW[0], holds ? [.45, 1.08, .24] : LOW[1]],
      poles: [[-.8, 0, -.6], [1, -.7, -.2]], lean: .03,
    }, look, detail);
    const { s, chest } = b, cloth = b.coat ?? TRENCH, fold = mix(cloth, 0x5a3a18, .42), light = mix(cloth, 0xffffff, .035);
    const trunk = new Form([[.6, .2, .16], [.75, .205, .168], [.9, .21, .172, 0, .008], [1.05, .225, .175, 0, .006], [1.15, .225, .16], [1.22, .15, .13], [1.265, .11, .108]]);
    s.loft(trunk, VEST, b.skirt, { seg: 22, caps: true }); b.neck(.105);
    shirt(b, trunk, WHITE, 1.04, 1.255, .09); tie(b, trunk, (r) => r % 3 === 1 ? 0x7e1f28 : RED, 1.22, 1.02, .034);
    buttons(b, trunk, 0, [.78, .86, .94, 1.0], 0x5c4426, .013);
    const outer = new Form([[.32, .32, .268], [.5, .3, .25], [.7, .262, .218], [.86, .248, .206, 0, .006], [1.02, .262, .212, 0, .006], [1.14, .268, .192], [1.22, .19, .155], [1.28, .13, .128]], 2.3);
    coat(b, outer, cloth, fold, { top: 1.255, gap: (y) => y < .86 ? .38 + (.86 - y) * .32 : .38 + (y - .86) * .45, hem: () => .34, lapel: { lo: .9, hi: 1.24, w: .72, col: light } });
    // Bavero alzato
    s.grid(4, 18, (r, c) => { const a = .75 + (Math.PI * 2 - 1.5) * c / 18, v = r / 4; return [Math.sin(a) * (.165 + .035 * v), 1.215 + .13 * v, Math.cos(a) * (.15 + .035 * v) - .01]; }, light, chest);
    for (const k of [-1, 1]) {
      buttons(b, outer, k * .165, [.74, .92], 0x6b4320, .02, .008);
      s.tube([outer.point(k * .7, .72, .012), outer.point(k * .98, .655, .014), outer.point(k * 1.2, .62, .012)], .02, light, b.skirt, { seg: 6, flat: .5 });
      s.box([k * .25, 1.262, .0], [.17, .026, .09], light, chest, [0, 0, -k * .4], 5); buttons(b, outer, k * .19, [1.18], 0x6b4320, .012, .01);
    }
    for (const i of [0, 1] as const) {
      b.leg(i, 0x5f4a34, [.104, .096, .094, .104, .118], .1); b.shoe(i, gloss(0x5a2f1a), 0x20120a, { w: .092, l: .175, h: .088 });
      b.armTube(i, cloth, [.09, .088, .092, .102, .106], { from: .05, seg: 14 }); b.armTube(i, light, [.099, .097], { from: .1, to: .17, sub: 1 });
      const k = i ? 1 : -1; s.ball([k * (b.b.shoulder[0] + .09), 1.18 - .43, .03], [.014, .014, .014], 0x6b4320, b.sleeve(i), { seg: 7 });
      b.fist(i, b.b.skin, { size: 1.02 });
    }
    b.face({ iris: 0x6a3c1c, hair: HAIR, eye: [.054, .06], gap: .122, nose: [.05, .044, .066], noseTint: 0xe39d76, brow: .02, browTilt: .02, mouth: .075, ears: 1.08, lash: 0x2a1812 });
    hair(b, HAIR, { front: .23, side: -.05, back: -.17 }); moustache(b, HAIR, { w: .125, r: .033, curl: -.004 });
    if (b.hat === 'own') fedora(b, mix(cloth, 0x8a6236, .3), 0x5a3820);
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const cy = y - .27, zz = z + .02, edge = 0x5f2c16;
      s.box([x - .05, cy, zz], [.37, .27, .13], CASE, hand, undefined, 7);
      for (const u of [-.1, .07]) s.box([x - .05 + u, cy, zz], [.028, .278, .138], edge, hand, undefined, 7);
      s.box([x - .05, cy + .045, zz], [.378, .012, .136], edge, hand, undefined, 7);
      for (const u of [-1, 1]) for (const v of [-1, 1]) s.ball([x - .05 + u * .165, cy + v * .115, zz + .03], [.032, .032, .045], 0xb9b2a6, hand, { e: 3, seg: 8 });
      s.tube([[x - .11, cy + .13, zz], [x - .1, y - .1, zz], [x, y - .09, zz], [x + .015, cy + .13, zz]], .016, edge, hand, { seg: 7 });
      for (const [u, v, w, h, c, t] of [[-.02, .075, .075, .05, 0x5d9e63, .1], [.09, -.02, .06, .06, 0x4c86b8, 0], [-.135, -.055, .06, .055, 0xd9a83e, -.2], [.02, -.08, .08, .055, 0xcf5148, .25]] as const) s.box([x - .05 + u, cy + v, zz + .066], [w, h, .008], c, hand, [0, 0, t], 6);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      for (const k of [-1, 1]) {
        const p = (u: number): V3 => [x + k * .062 - .03, y + .01 - u * .35, z + .06 + u];
        s.rod(p(-.12), p(.02), .034, .044, METAL, hand, 12); s.rod(p(.0), p(.16), .05, .062, METAL, hand, 12); s.rod(p(.14), p(.17), .068, .068, 0x6d6f6a, hand, 12); s.rod(p(-.14), p(-.115), .041, .041, INK, hand, 10); s.ball(p(.168), [.054, .054, .014], GLASS, hand, { seg: 10 });
      }
      s.rod([x - .06, y + .012, z + .06], [x, y + .012, z + .06], .022, .022, 0x6d6f6a, hand, 8);
    });
    b.extras(.365, .22);
    return b;
  },
  // Scruta l'orizzonte con il binocolo.
  habit(f, t, k) {
    move(f.hands[1], [.09, 1.5, .47], k); move(f.poles[1], [1, -.5, 0], k); f.grip[1] = k; const a = .3 * Math.sin(t * 1.6); push(f.chest, [.03, a, 0], k); push(f.head, [.04, a * .3, 0], k); push(f.hands[1], [-.02, 0, 0], k);
  },
  // Segue una pista: busto basso, testa che scruta a destra e a sinistra.
  walk(f, p) { f.grip = [.8, .5]; push(f.head, [.08, .38 * Math.sin(p * .5), 0]); push(f.hands[1], [-.06, .02, .06]); },
  acts: {
    // Caso risolto: indica il cielo.
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 5.6)); move(f.hands[1], [.38, 1.55 + .03 * h, .14]); move(f.poles[1], [1, -.3, 0]); f.grip[1] = 1; f.hips[1] += .09 * h * w; f.feet[0][1] += .09 * h * w; f.feet[1][1] += .16 * h * w; push(f.head, [-.12, .14, 0]);
    },
    collect(f, t) { push(f.head, [.18, -.2 + .1 * Math.sin(t * 6), .05]); push(f.hands[0], [.03, .1, .1]); push(f.chest, [.1, 0, 0]); },
    build(f, t) { move(f.hands[1], [.12, 1.42, .45]); f.grip[1] = 1; push(f.chest, [.18, .2 * Math.sin(t * 4), 0]); push(f.head, [-.08, 0, 0]); },
    surprise(f) { move(f.hands[1], [.36, 1.36, .3]); f.grip[1] = 1; push(f.chest, [-.15, .1, 0]); },
    defeat(f) { move(f.hands[0], [-.3, .84, .3]); push(f.head, [-.1, 0, .08]); },
  },
};
