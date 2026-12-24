import { Body, GOLD, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { LOW, around, brim, carry } from './wardrobe';

const LILAC = 0xb088d8, CURL = 0xc9ccd2, PINK = 0xe88aa2, BAG = 0xb8506e, PEARL = 0xfaf4ea;

export const signora: CastDef = {
  tempo: .97, free: 0, grip: [0, .75],
  gait: { beat: 1.05, stride: .1, lift: .035, bounce: .014, sway: .045, lean: -.02, crouch: 0, width: .07, swing: .05 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look), own = holds && !umbrella;
    const b = new Body({
      hip: .76, waist: .93, chest: .97, shoulder: [.195, 1.17], arm: .24, fore: .23, legs: .08, head: 1.67, neck: 1.285,
      skull: skull(.335, .375, .88), skin: 0xf8c9ac, shade: 0xe39b80,
    }, {
      hands: [umbrella ? [-.4, .98, .24] : [-.45, .9, .22], own ? [.24, 1.05, .33] : LOW[1]],
      poles: [[-.8, -.5, -.6], [.95, -.6, -.2]], wrists: [[0, .5, -.5], [0, 0, 0]], feet: [[-.08, 0, .06], [.08, 0, .02]],
    }, look, detail, { tail: [0, 1.6, -.3] });
    const { s, chest, head, cap, torso } = b, gown = b.coat ?? LILAC, deep = mix(gown, 0x4a2a80, .45), pale = mix(gown, 0xffffff, .3), lace = 0xf6eefc;
    // Gonna ampia con pieghe morbide e pizzo in fondo
    const skirt = new Form([[.045, .36, .33], [.2, .345, .315], [.42, .3, .27], [.62, .25, .22], [.78, .205, .18], [.9, .165, .145], [.96, .158, .14]]);
    s.grid(14, 40, (r, c) => { const a = c / 40 * Math.PI * 2, p = skirt.at(r / 14 * 6), w = Math.max(0, .8 - p[0]) * .028 * Math.cos(a * 10); return [(p[1] + w) * Math.sin(a), p[0], (p[2] + w) * Math.cos(a)]; }, pale, b.skirt);
    const hemAt = (a: number, y: number, g: number): V3 => { const p = skirt.level(y), w = (.8 - y) * .028 * Math.cos(a * 10) + g; return [(p[1] + w) * Math.sin(a), y, (p[2] + w) * Math.cos(a)]; };
    s.grid(3, 60, (r, c) => { const a = c / 60 * Math.PI * 2; return hemAt(a, .05 + r / 3 * (.085 + .022 * Math.abs(Math.sin(a * 10))), .007); }, lace, b.skirt);
    if (detail === 1) for (let i = 0; i < 20; i++) for (const q of [0, 1]) s.ball(hemAt((i + q * .5) * .31416, .075 + q * .035, .009), [.013, .013, .013], q ? pale : gown, b.skirt, { seg: 6 });
    // Drappeggio sopra la gonna
    s.grid(8, 32, (r, c) => { const a = c / 32 * Math.PI * 2, v = r / 8, lo = .5 + .2 * Math.max(0, Math.cos(a)) ** 1.5 + .025 * Math.cos(a * 6), y = lo + (.94 - lo) * v; return skirt.point(a, y, .024 + .024 * Math.sin(v * Math.PI)); }, gown, b.skirt);
    s.tube(around(26, (a) => skirt.point(a, .5 + .2 * Math.max(0, Math.cos(a)) ** 1.5 + .025 * Math.cos(a * 6), .024)), .011, deep, b.skirt, { closed: true, rows: 48, seg: 5 });
    const bodice = new Form([[.9, .163, .143], [1.0, .175, .158, 0, .008], [1.09, .19, .178, 0, .014], [1.17, .186, .15], [1.235, .135, .118]]);
    s.loft(bodice, gown, torso, { seg: 24 });
    s.loft([[.895, .176, .156], [.955, .172, .153]], deep, torso, { seg: 24, sub: 1 });
    s.patch([[-.095, 1.13], [.095, 1.13], [.11, 1.25], [-.11, 1.25]], bodice, .012, b.b.skin, chest, { n: 5 });
    s.loft([[1.2, .165, .13], [1.27, .1, .095]], b.b.skin, chest, { seg: 18 });
    for (let i = 0; i < 9; i++) { const u = -1 + i / 4, x = .1 * u; s.ball([x, 1.125 + .012 * (i % 2) + .02 * u * u, bodice.front(x, 1.13) + .014], [.021, .021, .014], lace, chest, { seg: 7 }); }
    b.neck(.078);
    for (let i = 0; i < 15; i++) { const a = -2 + i / 14 * 4; s.ball([Math.sin(a) * .112, 1.262 - .05 * Math.max(0, Math.cos(a)), .015 + Math.cos(a) * .12], [.0165, .0165, .0165], PEARL, chest, { seg: 7 }); }
    for (const i of [0, 1] as const) {
      const k = i ? 1 : -1, [sx, sy] = b.b.shoulder;
      b.leg(i, pale, [.05, .055, .06, .07, .08], .1); b.shoe(i, deep, 0x3a2160, { w: .066, l: .13, h: .07 });
      b.armTube(i, b.b.skin, [.052, .056, .062, .066], { from: .02 });
      s.ball([k * (sx + .012), sy - .015, 0], [.112, .108, .112], (_r, c) => c % 3 ? gown : pale, b.arms[i].arm, { seg: 18 });
      s.loft([[sy - .125, .078, .078, k * sx], [sy - .085, .092, .092, k * sx]], lace, b.arms[i].arm, { seg: 14, sub: 1 });
      b.fist(i, WHITE, { size: .84, open: i === 0, cuff: lace });
    }
    b.face({ iris: 0x7d9cc4, hair: 0x9a9aa2, eye: [.06, .07], gap: .13, lashes: true, lash: 0x3a2a36, nose: [.033, .03, .034], brow: .0105, browTilt: -.05, lips: 0xd0506a, mouth: .062, blush: 0xf08a90, ears: .85 });
    // Onde grigie raccolte sulla nuca
    b.shell((a) => { const q = Math.abs(a); return q < 1.1 ? .2 + .05 * Math.cos(a * 2.2 + .5) : q < 1.6 ? -.12 : -.2; }, b.hat === 'own' || b.hat === 'straw' ? () => .27 : null, (a, v) => .042 + .02 * Math.sin(v * Math.PI) + .008 * Math.cos(a * 9 + v * 5), (_r, c) => c % 4 ? CURL : 0xaeb2ba, head, { seg: 34, rows: 7 });
    for (const k of [-1, 1]) for (const [x, y, z, r] of [[.305, 1.74, .15, .062], [.335, 1.64, .1, .07], [.33, 1.545, .05, .072], [.3, 1.46, 0, .064]] as const) s.ball([k * x, y, z], [r * .85, r, r], CURL, head, { seg: 9 });
    s.ball([0, 1.5, -.32], [.17, .14, .12], (_r, c) => c % 3 ? CURL : 0xb4b8c0, b.tail, { seg: 16 });
    for (const k of [-1, 1]) s.ball([k * .345, 1.535, .075], [.02, .026, .02], PEARL, head, { seg: 8 });
    if (b.hat === 'own') {
      const y = b.b.head + .2;
      s.loft([[y - .02, .35, .35], [y + .08, .335, .335], [y + .19, .28, .285], [y + .235, .16, .17], [y + .245, .001, .001]], gown, cap, { seg: 26 });
      s.loft([[y + .005, .358, .358], [y + .085, .345, .345]], deep, cap, { seg: 26, sub: 1 });
      brim(b, y, .34, .34, (a) => .215 + .025 * Math.cos(a), (a) => .06 * Math.sin(a) ** 2 - .035 * Math.cos(a) + .012 * Math.cos(a * 5), gown);
      for (let i = 0; i < 6; i++) { const a = i * 1.047; s.ball([.2 + Math.cos(a) * .045, y + .055 + Math.sin(a) * .045, .31], [.04, .04, .03], i % 2 ? 0xe27098 : 0xf08fb0, cap, { seg: 8 }); }
      s.ball([.2, y + .055, .335], [.028, .028, .022], 0xc84a78, cap, { seg: 8 });
      // Piuma che si arriccia all'indietro
      const quill: V3[] = [[-.27, y + .06, .2], [-.36, y + .2, .1], [-.45, y + .27, -.03], [-.56, y + .22, -.1]];
      s.tube(quill, (u) => .012 + .062 * Math.sin(Math.min(1, u * 1.1 + .06) * Math.PI) ** .7, (_r, c) => c % 2 ? 0xfafafc : 0xdcdfe8, cap, { seg: 10, rows: 12, flat: .4 });
    }
    if (own) b.hold(1, (hand, [x, y, z]) => {
      // Parasole appoggiato alla spalla
      const dir: V3 = [.3, .92, -.32], p = (u: number): V3 => [x + dir[0] * u, y - .04 + dir[1] * u, z + .06 + dir[2] * u], top = p(.98);
      s.tube([p(-.16), p(.4), p(1.06)], .013, 0xa5713a, hand, { seg: 7, rows: 6 });
      s.tube([p(-.16), [p(-.2)[0] - .01, p(-.2)[1] - .01, p(-.2)[2] + .02], [p(-.17)[0] - .05, p(-.2)[1] + .005, p(-.17)[2] + .03]], .016, 0x8a5a2a, hand, { seg: 7 });
      const ax: V3 = [.951, -.31, 0], az: V3 = [-.102, .293, .95];
      const dome = (g: number, col: (r: number, c: number) => number) => s.grid(6, 24, (r, c) => { const a = c / 24 * 6.2832, v = r / 6, q = (.46 + g) * Math.sin(v * 1.45), h = .25 * (1 - Math.cos(v * 1.45)) + (c % 3 === 0 && r === 6 ? .025 : 0) - g; return [0, 1, 2].map((i) => top[i] + (ax[i] * Math.sin(a) + az[i] * Math.cos(a)) * q - dir[i] * h) as unknown as V3; }, col, hand);
      dome(0, (r, c) => r === 5 ? 0xfbdde4 : Math.floor(c / 3) % 2 ? PINK : 0xf2a0b4); dome(-.01, () => 0xc76580);
      s.ball(p(1.07), [.02, .03, .02], GOLD, hand, { seg: 8 });
    });
    if (own) {
      const x = .335, y = .72, z = .2;
      s.box([x, y, z], [.2, .15, .09], BAG, b.scarf, [0, .35, .08], 4.5); s.box([x + .004, y + .035, z + .012], [.206, .075, .09], mix(BAG, 0xffffff, .14), b.scarf, [0, .35, .08], 4.5);
      s.ball([x + .018, y + .005, z + .062], [.016, .016, .01], GOLD, b.scarf, { seg: 8 });
      s.tube([[x - .07, y + .07, z + .03], [x - .06, y + .2, z + .05], [x, y + .27, z + .03], [x + .07, y + .2, z - .01], [x + .075, y + .07, z - .02]], .0095, mix(BAG, 0x401020, .3), b.scarf, { seg: 6 });
    }
    b.extras(.375, .19);
    return b;
  },
  // Fa ruotare il parasole e si guarda in giro.
  habit(f, t, k) {
    push(f.wrists[1], [.05 * Math.sin(t * 3), 1.1 * Math.sin(t * 2.4), 0], k); push(f.head, [-.06, -.3 * Math.sin(t * 1.4), -.09], k); push(f.hands[0], [-.02, .1, .04], k);
    f.face[4] = lerp(f.face[4], .72, k);
  },
  // Scivola: la gonna ondeggia, il busto quasi no.
  walk(f, p) {
    push(f.turn, [0, .05 * Math.sin(p), .025 * Math.sin(p)]); f.grip[1] = 1; push(f.hands[0], [-.03, .05 + .02 * Math.sin(p), 0]); push(f.head, [-.03, 0, .05 * Math.sin(p)]);
  },
  acts: {
    // Giro di valzer con la mano in alto.
    cheer(f, t, w) {
      const h = Math.sin(t * 4.6);
      push(f.turn, [0, .6 * Math.sin(t * 2.3), .05 * h]); f.hips[1] += .05 * Math.abs(h) * w; move(f.hands[0], [-.44, 1.38 + .04 * h, .16]); move(f.poles[0], [-1, -.4, 0]); push(f.head, [-.12, 0, .1 * h]); f.grip[1] = 1;
    },
    // Mano al cuore, lusingata.
    collect(f, t) { move(f.hands[0], [-.02, 1.1, .3]); move(f.poles[0], [-1, -.5, .1]); push(f.head, [-.04, -.12, .12 * Math.sin(t * 7)]); f.hips[1] += .02 * Math.abs(Math.sin(t * 7)); },
    build(f, t) { move(f.hands[0], [-.4, 1.2 + .03 * Math.sin(t * 8), .32]); push(f.chest, [0, -.15, 0]); push(f.head, [0, -.28, 0]); },
    surprise(f) { move(f.hands[0], [-.12, 1.38, .4]); move(f.poles[0], [-1, -.5, .2]); push(f.chest, [-.14, 0, 0]); },
    defeat(f, t) { move(f.hands[0], [-.14, 1.36, .4]); push(f.head, [.04, 0, -.1 + .03 * Math.sin(t * 9)]); },
  },
};
