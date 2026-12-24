import { Body, GOLD, INK, PATENT, RED, WHITE, mix, skull } from './body';
import { move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { BROLLY, LOW, buttons, carry, coat, hair, moustache, peaked, pocket, shirt, strap, tie } from './wardrobe';

const BLUE = 0x3568a4, HAIR = 0x54331f, BAG = 0x7d4c2b;

export const postino: CastDef = {
  tempo: 1.09, free: 1, mood: { open: .6 },
  gait: { beat: 1.1, stride: .23, lift: .12, bounce: .055, sway: .03, lean: .06, crouch: .01, width: .11, swing: .16 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .68, waist: .86, chest: .92, shoulder: [.256, 1.15], arm: .255, fore: .235, legs: .116, head: 1.6, neck: 1.235,
      skull: skull(.335, .365, 1.03), skin: 0xf1b289, shade: 0xd48c64, mouth: .215,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.2, .9, .33] : LOW[0], holds ? [.45, 1.33, .25] : LOW[1]],
      poles: [[-1, -.2, -.3], [1, -.6, -.1]], lean: -.02,
    }, look, detail, { load: [-.22, 1.1, .1] });
    const { s, load } = b, blue = b.coat ?? BLUE, dark = mix(blue, 0x0b1836, .42), light = mix(blue, 0xffffff, .035);
    const trunk = new Form([[.58, .23, .19], [.74, .24, .205, 0, .006], [.9, .24, .205, 0, .01], [1.05, .24, .19, 0, .006], [1.13, .225, .165], [1.2, .15, .135], [1.245, .112, .11]], 2.3);
    s.loft(trunk, dark, b.skirt, { seg: 22, caps: true }); b.neck(.107);
    const outer = new Form(trunk.rings.map(([y, x, z, cx, cz]) => [y, x + .028, z + .026, cx, cz] as const), 2.3);
    coat(b, outer, blue, dark, { top: 1.225, gap: (y) => y < .97 ? .012 : .012 + (y - .97) * 2.1, hem: () => .57, lapel: { lo: .97, hi: 1.21, w: .52, col: light } });
    shirt(b, trunk, WHITE, 1.02, 1.235, .1); tie(b, trunk, dark, 1.2, 1.0, .034); buttons(b, outer, .03, [.7, .8, .9], GOLD, .02);
    for (const k of [-1, 1]) pocket(b, outer, k * .16, .78, .062, .1, light, dark);
    pocket(b, outer, .155, 1.06, .05, .075, light, dark);
    for (const i of [0, 1] as const) {
      b.leg(i, blue, [.11, .102, .1, .112, .124], .1); b.shoe(i, 0x33231b, 0x140d0a, { w: .098, l: .178, h: .09 });
      b.armTube(i, blue, [.086, .087, .092, .103, .108], { from: .07, seg: 14 }); b.armTube(i, WHITE, [.079, .077], { from: .03, to: .09, sub: 1 }); b.armTube(i, GOLD, [.094, .094], { from: .17, to: .195, sub: 1 });
      b.fist(i, b.b.skin, { size: 1.03 });
    }
    s.ball([-.352, 1.06, .02], [.014, .052, .048], 0xe9eef4, b.sleeve(0), { e: 3 }); s.ball([-.36, 1.06, .02], [.012, .034, .034], RED, b.sleeve(0), { e: 3 });
    b.face({ iris: 0x5a3216, hair: HAIR, eye: [.053, .06], gap: .125, nose: [.054, .047, .062], noseTint: 0xe59d76, brow: .021, browTilt: -.03, mouth: .085, blush: 0xe89374, ears: 1.08, lash: 0x2a1812 });
    hair(b, HAIR, { front: .24, side: -.05, back: -.17 }); moustache(b, HAIR, { w: .155, r: .038, curl: .012 });
    if (b.hat === 'own') peaked(b, blue, dark, PATENT, (y, z) => {
      s.ball([0, y, z + .002], [.028, .034, .016], GOLD, b.cap, { seg: 9 });
      for (const k of [-1, 1]) for (const q of [0, 1, 2]) s.tube([[k * .02, y - .014 * q + .01, z + .002], [k * (.095 - q * .02), y + .028 - q * .02, z - .022]], (u) => .0125 * (1.1 - u), GOLD, b.cap, { seg: 6, rows: 3 });
    });
    if (holds) {
      strap(b, outer, mix(BAG, INK, .2), [.17, 1.17], [-.27, .74], .022);
      // Borsa di cuoio sul fianco, con patta e fibbia
      const x = -.36, y = .7, z = .12, t: V3 = [0, -.55, .06], d = (u: number, v: number, w: number): V3 => [x + Math.cos(.55) * u - Math.sin(.55) * w, y + v, z + Math.sin(.55) * u + Math.cos(.55) * w];
      s.box([x, y, z], [.33, .27, .15], BAG, load, t, 5); s.box(d(0, .055, .008), [.342, .17, .16], mix(BAG, 0xc07a42, .35), load, t, 5);
      s.box(d(0, -.035, .088), [.05, .1, .012], mix(BAG, INK, .3), load, t, 6); s.box(d(0, -.05, .096), [.042, .042, .012], GOLD, load, t, 5);
      for (const q of [0, 1, 2]) s.box(d(-.04 + q * .03, .15, -.02 - q * .012), [.2, .08, .008], q % 2 ? 0xf0e6cc : WHITE, load, [0, -.55, .08 - q * .06], 8);
      b.hold(1, (hand, [hx, hy, hz]) => {
        const w: V3 = [-.1, -.2, .3], cx = hx + .02, cy = hy + .11, cz = hz + .075, p = (u: number, v: number): V3 => [cx + u * .94 - v * .3, cy + u * .28 + v * .95, cz + .013 + u * .19 - v * .1];
        s.box([cx, cy, cz], [.32, .21, .016], 0xf6ecd2, hand, w, 12);
        s.tube([p(-.15, .092), p(0, -.012), p(.15, .092)], .005, 0xc4ae82, hand, { seg: 5, rows: 8 }); s.tube([p(-.15, -.09), p(-.03, .01)], .004, 0xd3c094, hand, { seg: 5 }); s.tube([p(.15, -.09), p(.03, .01)], .004, 0xd3c094, hand, { seg: 5 });
        s.box(p(.115, .06), [.045, .052, .006], RED, hand, w, 9);
      });
    }
    b.extras(.365, .22);
    return b;
  },
  // Legge l'indirizzo, poi cerca la porta giusta.
  habit(f, t, k) { const near = Math.sin(t * 1.9) > 0 ? 1 : .35; move(f.hands[1], [.22, 1.17, .41], k * near); f.grip[1] = k * near; push(f.head, [.18 * near, .26 * near - .35 * (1 - near), 0], k); f.face[1] *= 1 - .8 * k; push(f.wrists[1], [0, 0, -.25], k * near); },
  // Trotterella a balzi, la borsa rimbalza sul fianco.
  walk(f, p) { f.prop[2] = .14 * Math.abs(Math.sin(p)); f.prop[0] = -.08 * Math.sin(p); push(f.hands[0], [0, .015 * Math.sin(p * 2), .02]); move(f.hands[1], [.42, 1.12, .28 - .16 * Math.cos(p)], .8); push(f.head, [-.03, 0, .04 * Math.sin(p)]); },
  acts: {
    // C'è posta: sventola la lettera saltellando.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 6.2)); f.hips[1] += .13 * h * w; f.feet.forEach((q, i) => { q[1] += .13 * h * w; q[2] += (i ? -.1 : .1) * h; }); move(f.hands[1], [.4, 1.55, .12]); move(f.poles[1], [1, -.4, 0]); f.grip[1] = 1; f.wrists[1] = [0, 0, .45 * Math.sin(t * 14)]; f.prop[2] = .16 * h; push(f.head, [-.12, 0, .06 * Math.sin(t * 6.2)]); },
    // Infila la lettera nella borsa.
    collect(f, t) { const k = Math.sin(t * 5) * .5 + .5; move(f.hands[1], [-.12 + .25 * k, 1.0 + .15 * k, .36]); move(f.poles[1], [1, -.3, 0]); push(f.head, [.14, -.3, 0]); },
    build(f, t) { move(f.hands[1], [.3, 1.2, .42 + .05 * Math.sin(t * 10)]); f.grip[1] = 1; push(f.chest, [.1, .12, 0]); push(f.head, [.04, .1, 0]); },
    surprise(f) { push(f.hands[1], [.03, .12, -.04]); push(f.chest, [-.15, 0, 0]); f.prop[2] = .2; move(f.hands[0], [-.4, 1.02, .28]); },
    defeat(f) { move(f.hands[1], [.14, .96, .38]); f.grip[1] = .5; push(f.head, [.04, .12, 0]); },
  },
};
