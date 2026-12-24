import { Body, GOLD, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form } from './sculpt';
import { BROLLY, LOW, buttons, carry, collar, toque } from './wardrobe';

const PINK = 0xe07f9d, CREAM = 0xfdf0ee, BLONDE = 0xeec05e, JEANS = 0x5f93a8;

export const pasticcera: CastDef = {
  tempo: 1.08, free: 0, grip: [0, 1], mood: { open: .7 },
  gait: { beat: 1.12, stride: .14, lift: .09, bounce: .05, sway: .07, lean: .01, crouch: .01, width: .105, swing: .05 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .63, waist: .82, chest: .89, shoulder: [.235, 1.115], arm: .24, fore: .225, legs: .108, head: 1.57, neck: 1.21,
      skull: skull(.345, .365, 1.0), skin: 0xf9c9a4, shade: 0xe29a78, mouth: .195,
    }, {
      hands: [umbrella ? BROLLY : [-.29, .82, .12], holds ? [.43, 1.08, .28] : LOW[1]],
      poles: [[-1, 0, -.35], [1, -.8, -.2]], wrists: [[0, .4, .3], [0, 0, 0]], lean: -.02,
    }, look, detail, { tail: [0, 1.45, -.25] });
    const { s, chest, torso, skirt, head } = b, pink = b.coat ?? PINK, dark = mix(pink, 0x7a1f45, .35), pale = mix(pink, 0xffffff, .5);
    const dress = new Form([[.27, .325, .285], [.42, .31, .272], [.6, .283, .25], [.74, .25, .222], [.82, .236, .208, 0, .004], [.94, .25, .23, 0, .016], [1.05, .245, .215, 0, .014], [1.13, .205, .162], [1.2, .125, .118]], 2.2);
    s.loft(dress, (_r, _c, _x, y) => y < .84 ? pink : CREAM, skirt, { seg: 28, sub: 3, caps: true }); b.neck(.1); collar(b, 0xffffff, 1.205, .098);
    // Grembiule a righe con pettorina
    const wrap = new Form(dress.rings.map(([y, x, z, cx, cz]) => [y, x + .012, z + .012, cx, cz] as const), 2.2);
    const stripes = (u: number) => Math.floor(u * 15) % 3 === 1 ? 0xfadfe6 : mix(pink, 0xffffff, .07);
    s.grid(9, 30, (r, c) => { const v = r / 9, y = .33 + .5 * v, a = (c / 30 * 2 - 1) * 1.12; return wrap.point(a, y, .008 + .006 * (1 - v) * Math.cos(a * 9)); }, (_r, c) => stripes(c / 30), skirt);
    s.tube(Array.from({ length: 13 }, (_, i) => wrap.point((i / 12 * 2 - 1) * 1.12, .33, .012)), .009, pale, skirt, { seg: 5, rows: 20 });
    s.grid(6, 15, (r, c) => { const v = r / 6, y = .83 + .25 * v, x = (.17 - .045 * v) * (c / 15 * 2 - 1); return [x, y, wrap.front(x, y) + .008]; }, (_r, c) => stripes(c / 15), torso);
    s.seam([[-.17, .84], [-.128, 1.078], [0, 1.082], [.128, 1.078], [.17, .84]], wrap, .008, pale, torso, .008);
    s.loft(new Form([.8, .86].map((y) => { const [, x, z, cx, cz] = wrap.level(y); return [y, x + .02, z + .02, cx, cz] as const; }), 2.2), dark, torso, { seg: 26, sub: 1 });
    for (const k of [-1, 1]) {
      s.tube([[k * .115, 1.07, wrap.front(.115, 1.07) + .014], [k * .135, 1.14, .16], [k * .12, 1.2, .02], [k * .1, 1.12, -.14], [k * .13, .84, -.215]], .021, pink, chest, { seg: 6, rows: 14, flat: .6 });
      if (!b.cloaked) s.tube([[0, .83, -.23], [k * .09, .88, -.27], [k * .11, .8, -.27], [0, .83, -.235], [k * .05, .7, -.28], [k * .08, .56, -.31]], .017, dark, b.hips, { seg: 6, rows: 16 });
    }
    s.grid(4, 8, (r, c) => { const v = r / 4, x = .105 * (c / 8 * 2 - 1) * (.72 + .28 * Math.sin(Math.min(1, v * 1.6) * Math.PI / 2)), y = .52 + .15 * v; return [x, y, wrap.front(x, y) + .024]; }, mix(pink, 0xffffff, .16), skirt); s.seam([[-.105, .672], [0, .667], [.105, .672]], wrap, .008, pale, skirt, .025);
    buttons(b, wrap, -.05, [1.125], GOLD, .014, .002); buttons(b, wrap, .05, [1.125], GOLD, .014, .002);
    for (const i of [0, 1] as const) {
      b.leg(i, JEANS, [.086, .092, .094, .104, .116], .15); s.loft([[.05, .05, .055, (i ? 1 : -1) * .108], [.17, .056, .06, (i ? 1 : -1) * .108]], b.b.skin, b.legs[i].calf, { seg: 9 }); b.shoe(i, 0xd9688a, 0x8f3554, { w: .08, l: .15, h: .07 });
      b.armTube(i, b.b.skin, [.06, .068, .076], { from: .02, to: .55 }); b.armTube(i, CREAM, [.09, .1, .106, .108], { from: .45, seg: 14 }); b.armTube(i, 0xf2d8d8, [.096, .1], { from: .43, to: .52, sub: 1 }); b.fist(i, b.b.skin, { size: .95, open: i === 1 });
    }
    b.face({ iris: 0x6b7a4a, hair: 0xb07f38, eye: [.058, .067], gap: .13, lashes: true, lash: 0x3b2418, nose: [.038, .034, .04], noseTint: 0xf0a688, brow: .013, browTilt: -.05, lips: 0xd8606c, mouth: .085, blush: 0xf28a84, ears: .85 });
    // Biondi con ciuffo di lato e boccoli raccolti
    const hatted = b.hat === 'own' || b.hat === 'straw', lit = 0xf8d684, paint = (_r: number, c: number) => c % 4 ? BLONDE : lit;
    b.shell((a) => { const q = Math.abs(a); return q < 1.15 ? .185 + .06 * Math.sin(a * 1.9 - .4) - .12 * Math.max(0, q - .7) : q < 1.6 ? -.13 : -.2; }, hatted ? () => .27 : null, (a, v) => .04 + .018 * Math.sin(v * Math.PI) + .006 * Math.cos(a * 10), paint, head, { seg: 36, rows: 7 });
    for (const k of [-1, 1]) { s.tube([[k * .3, 1.72, .17], [k * .355, 1.58, .12], [k * .36, 1.44, .08], [k * .27, 1.36, .07], [k * .2, 1.4, -.04]], (u) => .068 * Math.sin((.2 + .72 * u) * Math.PI) ** .6 + .005, k < 0 ? BLONDE : 0xe9b750, head, { seg: 9, rows: 14 }); s.tube([[k * .33, 1.6, .02], [k * .37, 1.47, -.02], [k * .3, 1.35, -.06]], (u) => .075 * Math.sin((.2 + .7 * u) * Math.PI) ** .6 + .005, lit, head, { seg: 8 }); }
    s.tube([[.22, 1.42, -.24], [0, 1.36, -.34], [-.22, 1.42, -.24]], (u) => .06 + .055 * Math.sin(u * Math.PI), paint, b.tail, { seg: 12, rows: 9 });
    if (b.hat === 'own') toque(b, 0xfde6e6);
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      // Torta glassata in equilibrio sul palmo
      const cx = x + .0, cz = z + .05, o = y + .045;
      s.loft([[o - .01, .06, .06, cx, cz], [o, .17, .17, cx, cz], [o + .014, .215, .215, cx, cz], [o + .02, .2, .2, cx, cz], [o + .012, .001, .001, cx, cz]], 0xb9d3e4, hand, { seg: 26, sub: 1 });
      s.loft([[o + .014, .145, .145, cx, cz], [o + .065, .15, .15, cx, cz], [o + .066, .152, .152, cx, cz], [o + .09, .152, .152, cx, cz], [o + .091, .15, .15, cx, cz], [o + .15, .15, .15, cx, cz]], (r) => r === 2 ? 0xf08aa4 : 0xe0aa62, hand, { seg: 24, sub: 1 });
      s.grid(6, 32, (r, c) => { const a = c / 32 * 6.2832, drip = .03 + .028 * Math.max(0, Math.cos(a * 7)) + .012 * Math.cos(a * 3), [rr, yy] = [[.16, .15 - drip], [.168, .15 - drip * .5], [.165, .155], [.14, .178], [.07, .183], [.001, .184], [.001, .184]][r]; return [cx + Math.sin(a) * rr, o + yy, cz + Math.cos(a) * rr]; }, 0xfbd3dc, hand);
      for (let i = 0; i < 8; i++) { const a = i * .785; s.ball([cx + Math.sin(a) * .115, o + .188, cz + Math.cos(a) * .115], [.021, .019, .021], i % 2 ? 0xf08aa4 : WHITE, hand, { seg: 7 }); }
      s.ball([cx, o + .21, cz], [.036, .034, .036], 0xd2203a, hand, { seg: 10 }); s.ball([cx - .01, o + .222, cz + .026], [.009, .009, .006], WHITE, hand, { seg: 6 }); s.tube([[cx, o + .235, cz], [cx + .01, o + .28, cz], [cx + .035, o + .3, cz]], .005, 0x5a3a1c, hand, { seg: 5 });
    });
    b.extras(.365, .23);
    return b;
  },
  // Annusa la torta e sospira.
  habit(f, t, k) { const sniff = Math.sin(t * 4); move(f.hands[1], [.3, 1.12, .38], k); push(f.head, [.1 + .05 * sniff, .3, -.05], k); push(f.chest, [-.03 * sniff, .1, 0], k); if (k > .6) f.face[7] = 1; f.face[1] = lerp(f.face[1], .15, k); },
  // Ancheggia, ma il piatto resta in bolla.
  walk(f, p) { push(f.turn, [0, .08 * Math.sin(p), .07 * Math.sin(p)]); push(f.chest, [0, 0, -.09 * Math.sin(p)]); push(f.hands[1], [0, .012 * Math.sin(p * 2), .03]); move(f.hands[0], [-.4, .92, .12 - .12 * Math.cos(p)]); push(f.head, [-.02, 0, .04 * Math.sin(p)]); },
  acts: {
    // Balla tenendo la torta in alto.
    cheer(f, t, w) { const h = Math.sin(t * 6), u = Math.abs(h); f.hips[1] += .08 * u * w; push(f.turn, [0, .2 * h, .1 * h]); f.feet[h > 0 ? 0 : 1][1] += .15 * u * w; move(f.hands[1], [.42, 1.28 + .03 * u, .2]); move(f.hands[0], [-.43, 1.32 + .05 * h, .16]); move(f.poles[0], [-1, -.5, 0]); push(f.head, [-.12, 0, .1 * h]); },
    // Ruba un dito di crema.
    collect(f, t) { const k = Math.sin(t * 5) * .5 + .5; move(f.hands[0], [lerp(-.06, .06, k), lerp(1.34, 1.16, k), .43]); move(f.poles[0], [-1, -.5, 0]); push(f.head, [.04, .16 * k, .06]); },
    // Decora la torta.
    build(f, t) { move(f.hands[1], [.3, 1.02, .36]); move(f.hands[0], [.1 + .05 * Math.cos(t * 8), 1.25, .4 + .04 * Math.sin(t * 8)]); move(f.poles[0], [-1, -.3, 0]); f.wrists[0] = [.9, 0, 0]; push(f.head, [.16, .2, 0]); f.face[1] = .1; },
    surprise(f) { move(f.hands[0], [-.12, 1.36, .4]); move(f.poles[0], [-1, -.5, 0]); push(f.hands[1], [0, .1, 0]); push(f.chest, [-.13, 0, 0]); },
    defeat(f) { move(f.hands[1], [.26, .86, .38]); move(f.hands[0], [-.15, 1.3, .39]); move(f.poles[0], [-1, -.5, 0]); push(f.head, [.04, .14, 0]); },
  },
};
