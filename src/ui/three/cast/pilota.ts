import { Body, GLASS, GOLD, RED, STEEL, mix, skull } from './body';
import { lerp, move, push, type CastDef, type Frame } from './act';
import { Form, gloss, type V3 } from './sculpt';
import { BROLLY, LOW, bootLeg, brim, carry, glasses, hair, moustache, pocket } from './wardrobe';

const LEATHER = gloss(0x82482a), TWEED = 0x865030, GLOVE = 0x6b4228, KHAKI = 0xa58c62, HUB: V3 = [.13, 1.0, .41], RIM = .235;
// Le mani restano sulla corona: girano con il volante.
const steer = (f: Frame, a: number, k = 1, both = true) => {
  f.prop[2] = lerp(f.prop[2], a, k);
  for (const i of both ? [0, 1] : [1]) { const q = a + (i ? .18 : Math.PI - .18); move(f.hands[i], [HUB[0] + Math.cos(q) * (RIM + .012), HUB[1] + Math.sin(q) * (RIM + .012) * .97, HUB[2] - .055 + Math.sin(q) * .06], k); }
};

export const pilota: CastDef = {
  tempo: 1.14, free: 0,
  gait: { beat: 1.2, stride: .24, lift: .13, bounce: .03, sway: .02, lean: .2, crouch: .05, width: .125, swing: 0 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look), wheel = holds && !umbrella;
    const b = new Body({
      hip: .67, waist: .86, chest: .92, shoulder: [.262, 1.15], arm: .255, fore: .235, legs: .125, head: 1.6, neck: 1.235,
      skull: skull(.332, .37, 1.0), skin: 0xeeb088, shade: 0xcf8a62, mouth: .22,
    }, {
      hands: [umbrella ? BROLLY : wheel ? [HUB[0] - .243, HUB[1] + .042, .366] : LOW[0], wheel ? [HUB[0] + .243, HUB[1] + .042, .366] : LOW[1]],
      poles: [[-1, -.7, -.2], [1, -.7, -.2]], lean: .02,
    }, look, detail, { load: HUB });
    const { s, chest, torso, cap } = b, hide = b.coat ?? LEATHER, dark = mix(hide, 0x1e0c04, .4), light = mix(hide, 0xffffff, .035);
    const jacket = new Form([[.68, .248, .205], [.74, .27, .224], [.84, .275, .23, 0, .008], [.98, .272, .222, 0, .01], [1.1, .264, .195], [1.17, .215, .165], [1.235, .13, .122]], 2.35);
    s.loft(jacket, hide, b.skirt, { seg: 28, caps: true });
    s.loft([[.655, .255, .212], [.735, .262, .218]], (_r, c) => c % 2 ? dark : mix(dark, hide, .35), b.skirt, { seg: 48, sub: 1 });
    b.neck(.108);
    s.loft([[1.17, .165, .15], [1.25, .135, .13], [1.32, .125, .122]], (_r, c) => c % 2 ? 0xf0e4c6 : 0xe4d6b2, chest, { seg: 28, sub: 2 });
    s.patch([[-.05, 1.05], [.05, 1.05], [.115, 1.2], [-.115, 1.2]], jacket, .012, 0xebdfc0, chest, { n: 5 });
    s.seam([[0, .69], [0, .88], [0, 1.06]], jacket, .009, STEEL, torso, .005);
    for (const k of [-1, 1]) {
      s.grid(4, 4, (r, c) => { const u = c / 4, v = r / 4, x = k * (.03 + .07 * v + .11 * u), y = 1.04 + .2 * v - .035 * u; return [x, y, jacket.front(x, y) + .018 + .012 * Math.sin(u * Math.PI)]; }, light, chest);
      pocket(b, jacket, k * .15, .9, .055, .085, light, dark); s.seam([[k * .06, 1.02], [k * .16, 1.0], [k * .25, 1.02]], jacket, .006, dark, torso, .003);
    }
    for (const i of [0, 1] as const) {
      const k = i ? 1 : -1;
      b.leg(i, KHAKI, [.098, .096, .128, .144, .138], .16); bootLeg(b, i, gloss(0x74421f), .33, .112); b.shoe(i, gloss(0x74421f), 0x2a1408, { w: .108, l: .185, h: .1 });
      b.armTube(i, hide, [.09, .098, .104, .11, .112], { from: .1, seg: 14 }); b.armTube(i, dark, [.084, .086], { from: .06, to: .13, sub: 1 });
      if (!i) { s.ball([k * .362, 1.07, .02], [.014, .05, .046], GOLD, b.sleeve(i), { e: 3 }); s.ball([k * .37, 1.07, .02], [.012, .036, .033], dark, b.sleeve(i), { e: 3 }); }
      b.fist(i, GLOVE, { size: 1.12, cuff: mix(GLOVE, 0x20100a, .3) });
    }
    b.face({ iris: 0x5a3216, hair: 0x4c2c1a, eye: [.052, .058], gap: .125, nose: [.052, .045, .062], noseTint: 0xe09a72, brow: .021, browTilt: .1, mouth: .085, ears: 1.05, lash: 0x2a1812, blush: 0xe59070 });
    hair(b, 0x4c2c1a, { front: .22, side: -.07, back: -.17 }); moustache(b, 0x4c2c1a, { w: .165, r: .036, curl: .035 });
    if (b.hat === 'own') {
      // Coppola morbida a spicchi con visiera corta
      const y = b.b.head + .17, cloth = TWEED, seam = mix(cloth, 0x1e0c04, .3);
      s.loft([[y - .015, .355, .36], [y + .05, .385, .39], [y + .13, .425, .42, 0, -.01], [y + .2, .36, .36, 0, -.015], [y + .245, .18, .18, 0, -.015], [y + .25, .001, .001, 0, -.015]], (_r, c) => c % 4 ? cloth : seam, cap, { seg: 32 });
      s.ball([0, y + .25, -.015], [.035, .02, .035], seam, cap, { seg: 9 });
      brim(b, y + .02, .345, .35, (a) => .15 * Math.max(0, Math.cos(a)) ** .6, (a) => -.055 * Math.max(0, Math.cos(a)), mix(cloth, 0xffffff, .06));
    }
    // Occhialoni alzati sulla coppola: gli occhi restano visibili e parlano.
    if (b.hat === 'own') {
      const y = b.b.head + .3; s.loft([[y - .025, .422, .418, 0, -.008], [y + .02, .432, .428, 0, -.01]], 0x2c1a12, cap, { seg: 28, sub: 1 });
      glasses(b, gloss(0x3a2a20), { q: .3, r: .082, z: .425, wire: .02, lens: GLASS, strap: 1, bone: cap });
    }
    if (wheel) {
      const o = b.load, [hx, hy, hz] = HUB, at = (a: number, r: number, l = 0): V3 => [hx + Math.cos(a) * r, hy + Math.sin(a) * r * .97, hz + Math.sin(a) * r * .24 + l];
      s.tube(Array.from({ length: 20 }, (_, i) => at(i / 20 * 6.2832, RIM)), .0245, gloss(RED), o, { closed: true, rows: 40, seg: 9 });
      for (const a of [.12, Math.PI - .12, -Math.PI / 2]) { s.tube([at(a, .05, .005), at(a, .14, -.01), at(a, RIM)], (u) => .03 - .008 * u, STEEL, o, { seg: 7, flat: .45 }); s.ball(at(a, .135, .008), [.014, .014, .012], 0x4a525a, o, { seg: 7 }); }
      s.ball(at(0, 0, .012), [.068, .066, .032], STEEL, o, { seg: 14 }); s.ball(at(0, 0, .034), [.042, .042, .018], 0x5a636c, o, { seg: 12 });
    }
    b.extras(.37, .22);
    return b;
  },
  // Prova le curve con il volante, sporgendosi di lato.
  habit(f, t, k) { const a = .85 * Math.sin(t * 2.6); if (f.hands[1][2] > .3) steer(f, a, k); push(f.turn, [0, 0, .12 * Math.sin(t * 2.6)], k); push(f.head, [0, -.18 * Math.sin(t * 2.6), .1 * Math.sin(t * 2.6)], k); f.face[3] = lerp(f.face[3], .35, k); },
  // Corre come se guidasse: piega in curva a ogni passo.
  walk(f, p) { const a = .5 * Math.sin(p * .5); if (f.hands[1][2] > .3) steer(f, a); push(f.turn, [0, 0, .11 * Math.sin(p * .5)]); push(f.head, [-.04, -.14 * Math.sin(p * .5), 0]); f.face[3] = .3; },
  acts: {
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 6)); f.hips[1] += .15 * h * w; f.feet.forEach((q) => { q[1] += .15 * h * w; q[3] += .35 * h; }); steer(f, .5 * Math.sin(t * 6), 1, false); move(f.hands[0], [-.4, 1.46 + .05 * h, .14]); move(f.poles[0], [-1, -.4, 0]); push(f.head, [-.12, 0, .06]);
    },
    collect(f, t) { steer(f, .35 * Math.sin(t * 9)); push(f.head, [0, .1, .08 * Math.sin(t * 9)]); f.hips[1] += .03 * Math.abs(Math.sin(t * 9)); },
    // Stringe un bullone sul mozzo.
    build(f, t) { steer(f, 0, 1, false); move(f.hands[0], [.1, 1.0, .44]); f.wrists[0] = [0, 0, .8 * Math.sin(t * 9)]; push(f.chest, [.14, 0, 0]); push(f.head, [.12, .1, 0]); },
    // Frenata: tutto indietro.
    surprise(f) { steer(f, 0); push(f.chest, [-.26, 0, 0]); f.feet[1][2] += .16; f.feet[1][3] = -.4; },
    hit(f, t) { steer(f, 1.1 * Math.sin(t * 20) * Math.exp(-2.4 * t)); },
    defeat(f, t) { steer(f, .1 * Math.sin(t * 2), 1, false); },
    sit(f, t) { steer(f, .5 * Math.sin(t * 1.4)); },
  },
};
