import { Body, GOLD, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type Paint, type V3 } from './sculpt';

const BLACK = 0x24272e, KNIT = 0x2c2f36, PALE = 0xe9e7e0, SACK = 0x4c8045, PANTS = 0x34363c;

export const ladro: CastDef = {
  tempo: 1.23, free: 1,
  gait: { beat: .74, stride: .26, lift: .27, bounce: .07, sway: .03, lean: .26, crouch: .1, width: .1, swing: .05 },
  sculpt(look, detail) {
    const holds = look.item !== 'empty' && look.item !== 'capeOnly', umbrella = look.accessory === 'acc-ombrello', sack = holds && !umbrella;
    const b = new Body({
      hip: .69, waist: .86, chest: .93, shoulder: [.222, 1.145], arm: .25, fore: .235, legs: .108, head: 1.6, neck: 1.225,
      skull: skull(.345, .375, .94), skin: 0xefb58d, shade: 0xc98d66,
    }, {
      hands: [umbrella ? [-.38, .98, .25] : sack ? [-.17, 1.1, .285] : [-.42, .9, .25], [.49, .98, .27]],
      poles: [[-1, -.75, -.1], [.8, -.5, -.6]], wrists: [[0, 0, 0], [-.5, -.2, .35]],
      hips: [0, -.085, -.02], lean: .17, feet: [[-.2, 0, -.05], [.19, 0, .12]],
    }, look, detail, { load: [-.2, 1.2, -.08] });
    const { s, chest, head, cap } = b, stripe = b.coat ?? BLACK, bands: Paint = (r) => Math.floor(r / 2) % 2 ? stripe : PALE;
    const jersey = new Form([[.62, .222, .176], [.72, .22, .172], [.84, .212, .164], [.96, .212, .16], [1.08, .215, .153], [1.17, .185, .138], [1.235, .115, .11]]);
    s.loft(jersey, bands, b.skirt, { seg: 24, sub: 3, caps: true });
    b.neck(.1);
    s.loft([[1.185, .16, .148], [1.23, .132, .13], [1.27, .118, .116]], stripe, chest, { seg: 16, sub: 1 });
    s.loft([[.595, .234, .19], [.665, .236, .19]], mix(stripe, 0xffffff, .08), b.skirt, { seg: 22, sub: 1 });
    for (const i of [0, 1] as const) {
      const x = (i ? 1 : -1) * b.b.legs;
      b.leg(i, PANTS, [.092, .09, .092, .106, .118], .11);
      s.loft([[.1, .1, .106, x], [.135, .097, .103, x]], 0x1f2126, b.trouser(i), { seg: 12, sub: 1 });
      b.shoe(i, 0x2a2622, 0x131110, { w: .092, l: .172, h: .085, toe: 0x3a342e });
      for (const q of [0, 1]) s.rod([x - .028, .108 - q * .018, .09 + q * .035], [x + .028, .108 - q * .018, .09 + q * .035], .006, .006, 0x5d554b, b.legs[i].foot, 5);
      b.armTube(i, (r) => r > 14 ? stripe : bands(r, 0, 0, 0, 0), [.08, .08, .08, .084, .09, .094], { from: .08, sub: 3, seg: 14 });
      b.fist(i, BLACK, { size: 1, open: i === 1, cuff: 0x3a3e47 });
    }
    b.face({ iris: 0x5a3317, hair: 0x2a1c17, eye: [.062, .062], gap: .125, nose: [.055, .05, .062], noseTint: 0xe39d75, brow: .021, browTilt: .3, mouth: .1, ears: 1.05, grin: true, lash: 0x0d0e12 });
    // Barba di due giorni
    b.shell(() => -.35, (a) => Math.abs(a) < .6 ? -.27 + .16 * (Math.abs(a) / .6) ** 2 : -.11 + .09 * (Math.abs(a) - .6), .003, mix(b.b.skin, 0x54483f, .3), head, { from: -1.4, to: 1.4, seg: 28, rows: 6 });
    // Mascherina con i fori: la stoffa gira attorno agli occhi.
    b.shell((a) => { const q = Math.abs(a); return q < .16 ? -.035 - .02 * q / .16 : q < .8 ? -.088 + .02 * Math.cos((q - .42) * 5) : -.05 + .05 * (q - .8); }, (a) => { const q = Math.abs(a); return q < .8 ? .088 + .03 * Math.sin(q * 3) : .1 - .06 * (q - .8); }, .009, BLACK, head, { from: -1.75, to: 1.75, seg: 36, rows: 5 });
    b.shell(() => -.02, () => .05, .012, BLACK, head, { from: 1.7, to: Math.PI * 2 - 1.7, seg: 16, rows: 3 });
    for (const k of [-1, 1]) s.tube([[.02, 1.62, -.36], [k * .06 + .03, 1.55, -.42], [k * .09 + .05, 1.44, -.41]], (u) => .026 - .012 * u, BLACK, b.tail, { seg: 6, flat: .5 });
    if (b.hat === 'own') {
      const rib = (_r: number, c: number) => c % 2 ? KNIT : 0x3d414b;
      b.shell(() => .13, null, (_a, v) => .04 + .025 * Math.sin(v * Math.PI), rib, cap, { seg: 44, rows: 8, tuck: false });
      b.shell((a) => .095 + .012 * Math.cos(a), (a) => .225 + .012 * Math.cos(a), (_a, v) => .05 + .024 * Math.sin(v * Math.PI), (_r, c) => c % 2 ? 0x24272d : 0x353943, cap, { seg: 44, rows: 5 });
    } else b.shell((a) => Math.abs(a) < 1.1 ? .2 + .02 * Math.cos(a * 7) : -.1, null, .03, 0x2a1c17, head, { seg: 30, rows: 7 });
    if (sack) {
      // Il sacco pende dietro la spalla; il collo passa sopra e finisce nel pugno.
      const seam = mix(SACK, 0x12260f, .42), lit = mix(SACK, 0xffffff, .1);
      s.ball([-.41, .99, -.27], [.29, .315, .27], (_r, c) => c % 7 === 3 ? mix(SACK, seam, .4) : SACK, b.load, { seg: 26, turn: [.15, 0, -.32] });
      s.ball([-.46, .87, -.24], [.265, .23, .25], SACK, b.load, { seg: 20 });
      s.tube([[-.41, 1.02, -.27], [-.37, 1.2, -.2], [-.29, 1.27, -.07], [-.215, 1.235, .08], [-.17, 1.13, .22], [-.165, 1.07, .3]], (u) => .05 + .19 * Math.sin(Math.PI * Math.min(1, .3 + u * .78)) ** 1.6, (_r, c) => c % 3 ? lit : mix(SACK, seam, .5), (_x, _y, z) => { const k = Math.min(1, Math.max(0, (z + .1) / .3)); return [[b.load, 1 - k], [chest, k]]; }, { seg: 12, rows: 14 });
      s.tube([[-.165, 1.06, .3], [-.16, .98, .325], [-.15, .92, .32]], (u) => .03 + .045 * u, (_r, c) => c % 2 ? SACK : seam, chest, { seg: 10, rows: 5 });
      // Foulbuck dipinto sul sacco
      const o: V3 = [-.47, 1.03, .005], mark = (pts: [number, number][]) => s.tube(pts.map(([x, y]) => [o[0] + x, o[1] + y, o[2] - 1.0 * x * x - 1.0 * y * y + x * .12 + .012] as V3), .017, GOLD, b.load, { seg: 6 });
      mark([[.07, .13], [.02, .145], [-.02, .11], [-.025, 0], [-.045, -.1], [-.09, -.12]]); mark([[-.08, .025], [0, .025], [.06, .03]]);
    }
    b.extras(.375, .19);
    return b;
  },
  // Si guarda alle spalle, poi dall'altra parte.
  habit(f, t, k) {
    const side = Math.sin(t * 2.6);
    push(f.head, [.05, .75 * side, 0], k); push(f.chest, [.04, .2 * side, 0], k); f.hips[1] -= .03 * k;
    f.face[5] = lerp(f.face[5], .022 * side, k); push(f.hands[1], [-.03, .06, .02 * side], k);
  },
  // In punta di piedi: ginocchia alte, corpo quasi fermo, mano avanti.
  walk(f, p) {
    for (const [i, q] of f.feet.entries()) { const a = p + i * Math.PI, up = Math.max(0, -Math.sin(a)); q[3] = .55 + .25 * up; q[1] += .05; }
    move(f.hands[1], [.36, 1.08 + .05 * Math.sin(p * 2), .42]); push(f.wrists[1], [.3 * Math.sin(p * 2), 0, 0]);
    push(f.head, [-.12, .3 * Math.sin(p * .5), 0]); push(f.chest, [0, .1 * Math.sin(p), 0]);
  },
  acts: {
    // Balletto furbo con il sacco in spalla.
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 6.6)), side = Math.sin(t * 6.6);
      f.hips[1] += (.08 + .1 * h) * w; push(f.turn, [0, .25 * side, .1 * side]); f.feet[side > 0 ? 0 : 1][1] += .24 * h * w; f.feet[side > 0 ? 1 : 0][1] += .04;
      move(f.hands[1], [.45, 1.42 + .08 * side, .12]); move(f.poles[1], [1, -.4, 0]); push(f.head, [-.05, 0, -.14 * side]);
    },
    // Si sfrega il bottino con la mano libera.
    collect(f, t) {
      move(f.hands[1], [.0, 1.0 + .04 * Math.sin(t * 18), .34]); move(f.poles[1], [.9, -.5, .2]); push(f.head, [.08, -.25, .06]); f.hips[1] += .02 * Math.sin(t * 18);
    },
    build(f, t) { move(f.hands[1], [.3, 1.0, .46]); push(f.wrists[1], [.5 * Math.sin(t * 16), 0, .4 * Math.sin(t * 11)]); push(f.chest, [.12, -.15, 0]); f.face[3] = .4; },
    surprise(f) { move(f.hands[1], [.46, 1.38, .16]); f.hips[1] += .1; push(f.chest, [-.3, 0, 0]); },
    defeat(f) { move(f.hands[1], [.17, 1.34, .4]); move(f.poles[1], [1, -.4, .2]); push(f.head, [0, 0, 0]); },
  },
};
