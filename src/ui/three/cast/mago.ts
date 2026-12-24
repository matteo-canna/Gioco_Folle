import { Body, GOLD, INK, PATENT, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, smooth, type V3 } from './sculpt';
import { BROLLY, LOW, bow, buttons, carry, coat, hair, moustache, shirt, topHat } from './wardrobe';

const BLACK = 0x2a2b38, VIOLET = 0x7a35a8, FUR = 0xfaf8f6;

export const mago: CastDef = {
  tempo: 1.02, free: 1, grip: [.85, 0], mood: { open: .7 },
  gait: { beat: .92, stride: .22, lift: .13, bounce: .05, sway: .04, lean: .03, crouch: .02, width: .08, swing: .04 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .72, waist: .89, chest: .95, shoulder: [.245, 1.175], arm: .255, fore: .24, legs: .106, head: 1.62, neck: 1.26,
      skull: skull(.32, .37, .92), skin: 0xf2bd98, shade: 0xd2926c, mouth: .205,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.12, 1.0, .39] : LOW[0], holds ? [.43, 1.36, .2] : LOW[1]],
      poles: [[-1, -.4, -.1], [1, -.6, 0]],
    }, look, detail);
    const { s, chest } = b, suit = b.coat ?? BLACK, dark = mix(suit, 0x000000, .4), vest = b.coat ? mix(suit, 0xffffff, .12) : VIOLET;
    const trunk = new Form([[.62, .202, .165], [.76, .212, .178], [.9, .212, .176, 0, .006], [1.05, .23, .18, 0, .006], [1.15, .22, .16], [1.22, .15, .13], [1.265, .11, .108]]);
    s.loft(trunk, (_r, _c, _x, y) => y < .75 ? BLACK : vest, b.skirt, { seg: 22, sub: 3, caps: true }); b.neck(.103);
    shirt(b, trunk, WHITE, 1.04, 1.255, .085); bow(b, trunk, VIOLET, 1.215, 1.05); buttons(b, trunk, 0, [.84, .91, .98], GOLD, .013);
    const outer = new Form([[.34, .235, .22], ...trunk.rings.map(([y, x, z, cx, cz]) => [y, x + .026, z + .024, cx, cz] as const)], 2.25);
    coat(b, outer, suit, dark, { top: 1.24, gap: (y) => y < .9 ? .34 + (.9 - y) * 2 : .34 + (y - .9) * .3, hem: (a) => .72 - .35 * Math.max(0, .1 - Math.cos(a)) ** .6, lapel: { lo: .9, hi: 1.225, w: .5, col: PATENT } });
    for (const i of [0, 1] as const) {
      b.leg(i, BLACK, [.1, .094, .094, .104, .115], .1); b.shoe(i, PATENT, 0x0a0a10, { w: .092, l: .182, h: .084 });
      b.armTube(i, suit, [.082, .082, .087, .098, .102], { from: .07, seg: 14 }); b.armTube(i, WHITE, [.076, .074], { from: .02, to: .1, sub: 1 }); b.fist(i, 0xf7f7f5, { size: 1.0 });
    }
    // Mantello foderato di viola e colletto a punte
    const other = look.cape && (look.item === 'cape' || look.item === 'capeOnly');
    if (!other) {
      const sheet = (g: number, col: number) => s.grid(9, 26, (r, c) => {
        const a = 1.3 + (Math.PI * 2 - 2.6) * c / 26, v = r / 9, y = 1.21 - 1.03 * v, w = .255 + .19 * v ** 1.2 + .03 * v * Math.cos(c * 1.35) + g;
        return [Math.sin(a) * w * (1.12 - .1 * v), y + .035 * v * Math.cos(c * 1.35), Math.cos(a) * (w * .85 + .02) - .03 - .07 * v];
      }, col, (_x, y) => { const k = smooth(1.2, .8, y); return [[chest, 1 - k], [b.fabric, k]]; });
      sheet(.006, 0x23242f); sheet(-.008, VIOLET);
    }
    for (const [g, col] of [[.008, 0x23242f], [-.004, 0x9448c4]] as const) s.grid(4, 20, (r, c) => { const a = .8 + (Math.PI * 2 - 1.6) * c / 20, v = r / 4, peak = Math.exp(-(((Math.min(a, 6.2832 - a) - 1.15) / .3) ** 2)), w = .15 + g + v * (.07 + .11 * peak); return [Math.sin(a) * w * 1.08, 1.225 + v * (.13 + .1 * peak), Math.cos(a) * w - .015]; }, col, chest);
    for (const k of [-1, 1]) s.ball([k * .13, 1.225, .13], [.024, .024, .016], GOLD, chest, { seg: 8 });
    b.face({ iris: 0x6a3f1c, hair: INK, eye: [.054, .062], gap: .123, nose: [.046, .04, .06], brow: .019, browTilt: -.06, mouth: .088, ears: 1, lash: 0x1d1418, blush: 0xe99878 });
    hair(b, 0x25232c, { front: .235, side: -.07, back: -.17, streak: 0x3b3947 }); moustache(b, 0x1d1c25, { w: .185, r: .03, curl: .085 });
    s.ball([0, b.b.head - .315, b.b.skull.front(0, -.315) + .006], [.024, .034, .014], 0x25232c, b.head, { seg: 8 });
    if (b.hat === 'own') topHat(b, 0x20212c, VIOLET, .37);
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      // Cilindro capovolto con il coniglio
      const cx = x + .235, cy = y + .035, cz = z + .1;
      s.loft([[cy - .25, .001, .001, cx, cz], [cy - .249, .135, .135, cx, cz], [cy - .12, .122, .122, cx, cz], [cy, .14, .14, cx, cz], [cy + .008, .225, .215, cx, cz], [cy + .022, .23, .22, cx, cz], [cy + .014, .13, .13, cx, cz], [cy - .05, .12, .12, cx, cz]], 0x20212c, hand, { seg: 24, sub: 1 });
      s.loft([[cy - .085, .132, .132, cx, cz], [cy - .02, .143, .143, cx, cz]], VIOLET, hand, { seg: 22, sub: 1 });
      s.ball([cx, cy + .03, cz], [.095, .09, .085], FUR, hand); s.ball([cx, cy + .14, cz + .015], [.088, .08, .08], FUR, hand, { seg: 14 });
      for (const k of [-1, 1]) {
        s.tube([[cx + k * .035, cy + .19, cz], [cx + k * .055, cy + .29, cz - .01], [cx + k * (.075 + (k < 0 ? .03 : 0)), cy + .36, cz + (k < 0 ? .03 : -.01)]], (u) => .029 * Math.sin((.22 + .72 * u) * Math.PI) ** .7 + .003, FUR, hand, { seg: 7, rows: 7, flat: .7 });
        s.tube([[cx + k * .037, cy + .21, cz + .017], [cx + k * .056, cy + .29, cz + .01], [cx + k * (.07 + (k < 0 ? .024 : 0)), cy + .335, cz + (k < 0 ? .036 : .004)]], (u) => .015 * Math.sin((.15 + .75 * u) * Math.PI) + .002, 0xf2a6b8, hand, { seg: 6, rows: 5 });
        s.ball([cx + k * .034, cy + .155, cz + .086], [.0135, .018, .01], 0x5a1c28, hand, { seg: 8 }); s.ball([cx + k * .03, cy + .163, cz + .096], [.005, .006, .003], 0xffffff, hand, { seg: 6 });
        s.ball([cx + k * .02, cy + .118, cz + .088], [.024, .019, .018], 0xffffff, hand, { seg: 8 }); s.ball([cx + k * .08, cy + .03, cz + .11], [.03, .024, .034], FUR, hand, { seg: 8 });
      }
      s.ball([cx, cy + .133, cz + .102], [.012, .009, .008], 0xe87a92, hand, { seg: 7 }); s.box([cx, cy + .1, cz + .1], [.016, .018, .006], 0xffffff, hand, undefined, 6);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const p = (u: number): V3 => [x - .015 + u * .28, y - .02 + u * .93, z + .072 + u * .12]; s.rod(p(-.13), p(.33), .0165, .0165, INK, hand, 9); s.rod(p(.33), p(.41), .018, .018, WHITE, hand, 9); s.rod(p(-.17), p(-.12), .018, .018, WHITE, hand, 9);
      s.ball(p(.47), [.03, .03, .012], 0xffe27a, hand, { e: .9, seg: 8 }); s.ball(p(.47), [.012, .03, .03], 0xffe27a, hand, { e: .9, seg: 8 });
    });
    b.extras(.37, .22);
    return b;
  },
  // Tre giri di bacchetta sul cilindro.
  habit(f, t, k) { move(f.hands[1], [.28 + .06 * Math.cos(t * 6), 1.34 + .05 * Math.sin(t * 6), .42], k); move(f.poles[1], [1, -.5, 0], k); f.wrists[1] = [1.5 * k, 0, .3 * Math.sin(t * 6) * k]; push(f.head, [.12, .12, 0], k); push(f.hands[0], [0, .02 * Math.sin(t * 6), 0], k); f.face[2] = lerp(f.face[2], .035, k); },
  // Incede teatrale, bacchetta come un direttore.
  walk(f, p) { f.grip[0] = 1; move(f.hands[1], [.46, 1.22 + .06 * Math.cos(p), .3 + .06 * Math.sin(p)]); f.wrists[1] = [.35 * Math.sin(p), 0, 0]; push(f.chest, [-.06, .1 * Math.sin(p), 0]); f.feet.forEach((q) => { q[3] -= .25 * (q[2] > .1 ? 1 : 0); }); push(f.head, [-.04, 0, 0]); },
  acts: {
    // Voilà: piroetta con il mantello e bacchetta al cielo.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 5)); push(f.turn, [0, .75 * Math.sin(t * 2.5), 0]); f.hips[1] += .1 * h * w; f.feet.forEach((q) => { q[1] += .1 * h * w; }); move(f.hands[1], [.37, 1.58, .12]); move(f.poles[1], [1, -.3, 0]); f.grip = [1, 1]; push(f.hands[0], [0, .1 * h, .02]); push(f.head, [-.12, 0, 0]); },
    collect(f, t) { move(f.hands[1], [.32, 1.28, .4]); f.wrists[1] = [1.4, 0, .5 * Math.sin(t * 13)]; push(f.hands[0], [0, .05 * Math.abs(Math.sin(t * 13)), 0]); push(f.head, [.1, .16, 0]); },
    // Un colpo di bacchetta e la casa è fatta.
    build(f, t) { const u = (t * 1.7) % 1, k = u < .55 ? u / .55 : 1 - (u - .55) / .45; move(f.hands[1], [lerp(.3, .44, k), lerp(1.12, 1.52, k), lerp(.47, .15, k)]); f.wrists[1] = [lerp(1.2, -.4, k), 0, 0]; push(f.chest, [lerp(.12, -.06, k), .1, 0]); },
    surprise(f) { push(f.hands[1], [.03, .12, 0]); push(f.hands[0], [0, .12, .02]); push(f.chest, [-.16, 0, 0]); },
    defeat(f) { move(f.hands[1], [.36, .88, .3]); push(f.hands[0], [0, -.03, .02]); push(f.head, [.06, .1, 0]); },
  },
};
