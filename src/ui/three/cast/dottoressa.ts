import { Body, GOLD, INK, RED, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';

const TEAL = 0x3fb8a6, HAIR = 0x3a2018, COAT = 0xf6f9fc, PAPER = 0xfdfbf2;

export const dottoressa: CastDef = {
  tempo: 1.12, free: 1,
  gait: { beat: 1.12, stride: .2, lift: .1, bounce: .035, sway: .035, lean: .07, crouch: .015, width: .085, swing: .13 },
  sculpt(look, detail) {
    const holds = look.item !== 'empty' && look.item !== 'capeOnly', umbrella = look.accessory === 'acc-ombrello';
    const b = new Body({
      hip: .76, waist: .95, chest: .98, shoulder: [.205, 1.2], arm: .25, fore: .235, legs: .098, head: 1.71, neck: 1.33,
      skull: skull(.352, .4, .84), skin: 0xa8653f, shade: 0x8a4c2e,
    }, {
      hands: [umbrella ? [-.36, .98, .25] : [-.4, .79, .08], holds ? [.25, .95, .29] : [.36, .77, .06]],
      poles: [[-.6, 0, -.8], [.9, -.3, -.5]], lean: 0,
    }, look, detail, { tail: [.1, 1.6, -.33] });
    const { s, chest, head } = b, coat = b.coat ?? COAT, fold = mix(coat, 0x5a7d9a, .28), deep = mix(TEAL, 0x0d4a4a, .4);
    const scrubs = new Form([[.68, .19, .145], [.8, .198, .15], [.95, .17, .137], [1.1, .185, .15], [1.19, .185, .14], [1.265, .125, .112], [1.315, .088, .085]]);
    s.loft(scrubs, TEAL, b.skirt, { seg: 22, caps: true });
    // Scollo a V
    for (let i = 0; i < 4; i++) { const w0 = .085 * (1 - i / 4), w1 = .085 * (.75 - i / 4), y0 = 1.3 - i * .03; s.patch([[-w1, y0 - .032], [w1, y0 - .032], [w0, y0], [-w0, y0]], scrubs, .006, b.b.skin, chest, { n: 1 }); }
    s.seam([[-.092, 1.3], [-.05, 1.24], [0, 1.175], [.05, 1.24], [.092, 1.3]], scrubs, .011, deep, chest, .004);
    b.neck(.088);
    for (const i of [0, 1] as const) {
      b.leg(i, TEAL, [.1, .092, .088, .098, .108], .105);
      s.loft([[.1, .106, .112, (i ? 1 : -1) * .098], [.135, .102, .108, (i ? 1 : -1) * .098]], deep, b.trouser(i), { seg: 12, sub: 1 });
      b.shoe(i, 0xf7f8fa, 0xc4ced8, { w: .088, l: .155, h: .088, toe: 0xffffff });
      b.armTube(i, coat, [.082, .078, .076, .083, .087], { from: .05 });
      b.armTube(i, fold, [.088, .086], { from: .04, to: .13, sub: 1 });
      b.fist(i, b.b.skin, { size: .9 });
    }
    // Camice aperto davanti
    const gown = new Form([[.4, .285, .232], [.55, .272, .22], [.76, .245, .196], [.95, .207, .176], [1.1, .22, .184], [1.19, .222, .172], [1.262, .15, .14], [1.3, .105, .108]]);
    const gap = .44;
    s.loft(gown, coat, b.skirt, { from: gap, to: Math.PI * 2 - gap, seg: 26 });
    s.loft(gown, fold, b.skirt, { from: gap - .01, to: Math.PI * 2 - gap + .01, seg: 26, grow: -.012 });
    for (const k of [-1, 1]) {
      const edge = (y: number, out = 0): V3 => { const p = gown.point(k * (gap + out), y, .006); return [...p]; };
      s.tube([edge(.4), edge(.6), edge(.8), edge(.95), edge(1.08)], .009, fold, b.skirt, { seg: 5 });
      // Risvolti
      s.grid(6, 3, (r, c) => { const v = r / 6, y = 1.02 + .26 * v, w = Math.sin(Math.min(1, v * 1.25) * Math.PI * .62) * .34; return gown.point(k * (gap - .02 + w * c / 3), y, .02 + .008 * Math.sin(c)); }, coat, chest);
      s.tube(Array.from({ length: 6 }, (_, r) => { const v = r / 5, w = Math.sin(Math.min(1, v * 1.25) * Math.PI * .62) * .34; return gown.point(k * (gap - .02 + w), 1.02 + .26 * v, .024) as V3; }), .0065, fold, chest, { seg: 5 });
      // Tasche
      s.grid(3, 4, (r, c) => gown.point(k * (.68 + .42 * c / 4), .56 + .13 * r / 3, .013), mix(coat, fold, .35), b.skirt);
      s.tube([0, 1, 2, 3].map((c) => gown.point(k * (.66 + .46 * c / 3), .695, .015) as V3), .009, fold, b.skirt, { seg: 5 });
    }
    s.box([.115, 1.1, gown.front(.115, 1.1) + .016], [.07, .045, .012], (_r, c) => c % 2 ? WHITE : 0xe6edf2, chest, [0, .4, 0], 6);
    s.box([.115, 1.092, gown.front(.115, 1.1) + .024], [.05, .008, .006], 0x4a6b80, chest, [0, .4, 0], 5);
    // Stetoscopio
    const TUBE = 0x35404c, at = (x: number, y: number): V3 => [x, y, gown.front(Math.abs(x), y) + .036];
    s.tube([at(-.115, 1.0), at(-.13, 1.12), at(-.125, 1.24), [-.1, 1.315, .02], [0, 1.335, -.105], [.1, 1.315, .02], at(.125, 1.24), at(.135, 1.1), at(.12, 1.02)], .0135, TUBE, chest, { seg: 7, rows: 30 });
    s.ball([.12, .985, gown.front(.12, 1) + .045], [.04, .04, .018], 0xb9c3cb, chest); s.ball([.12, .985, gown.front(.12, 1) + .06], [.026, .026, .01], 0xeef3f6, chest);
    for (const k of [-1, 1]) s.tube([at(-.115, 1.0), at(-.115 + k * .035, .95), at(-.115 + k * .03, .885)], .008, 0xaab6bf, chest, { seg: 6 });

    b.face({ iris: 0x5b2f18, hair: 0x2b1711, eye: [.066, .078], gap: .138, lashes: true, lash: 0x1b0e0c, nose: [.036, .032, .036], brow: .0125, browTilt: -.05, lips: 0xa8483f, mouth: .076, blush: 0xb8623f, ears: .92 });
    // Capelli raccolti con la riga di lato
    const part = (a: number) => Math.abs(a) < 1.15 ? .195 + .06 * Math.cos((a + .34) * 2.3) - .13 * Math.max(0, Math.abs(a) - .6) : Math.abs(a) < 1.75 ? .06 - .16 * (Math.abs(a) - 1.15) : -.06 - .16 * Math.min(1, (Math.abs(a) - 1.75) * 1.2);
    const strand = mix(HAIR, 0x9a6038, .13);
    b.shell(part, null, (a, v) => .034 + .022 * Math.sin(v * Math.PI) + .005 * Math.cos(a * 13) + (Math.abs(a) > 1.8 ? .018 : 0), (_r, c) => c % 5 === 2 ? strand : HAIR, head, { seg: 40, rows: 9 });
    for (const k of [-1, 1]) s.tube([[k * .335, 1.86, .1], [k * .372, 1.74, .062], [k * .36, 1.62, .015]], (u) => .034 * (1 - u) + .006, HAIR, head, { seg: 6 });
    s.ball([.1, 1.6, -.36], [.05, .05, .045], 0x2fa292, b.tail);
    s.ball([.16, 1.53, -.4], [.105, .13, .1], HAIR, b.tail, { turn: [0, 0, .45] });
    s.tube([[.17, 1.52, -.4], [.25, 1.4, -.39], [.27, 1.27, -.35], [.23, 1.17, -.32]], (u) => .098 * (1 - u) ** .6 + .006, (_r, c) => c % 3 ? HAIR : strand, b.tail, { seg: 9 });
    if (b.hat === 'own') {
      // Nel disegno è a testa scoperta: un cerchietto lascia vedere i capelli.
      s.tube(Array.from({ length: 13 }, (_, i) => { const a = -1.36 + 2.72 * i / 12; return [.402 * Math.sin(a), 1.735 + .425 * Math.cos(a), .03 - .03 * Math.cos(a)] as V3; }), .016, 0x2fa292, b.cap, { rows: 30, seg: 7, flat: 1.5 });
    }
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const cy = y - .27;
      s.box([x - .02, cy, z + .01], [.31, .23, .17], 0xf3f5f7, hand, undefined, 6);
      s.box([x - .02, cy + .075, z + .01], [.318, .018, .178], 0x9db0bd, hand, undefined, 6);
      s.box([x - .02, cy - .02, z + .098], [.045, .13, .014], RED, hand, undefined, 7); s.box([x - .02, cy - .02, z + .098], [.13, .045, .014], RED, hand, undefined, 7);
      for (const k of [-1, 1]) { s.box([x - .02 + k * .158, cy - .02, z + .01], [.012, .1, .035], RED, hand, undefined, 7); s.box([x - .02 + k * .158, cy - .02, z + .01], [.012, .035, .1], RED, hand, undefined, 7); }
      s.tube([[x - .11, cy + .1, z + .01], [x - .09, cy + .165, z + .01], [x - .02, y - .1, z + .005], [x + .05, cy + .165, z + .01], [x + .07, cy + .1, z + .01]], .017, 0x3a4754, hand);
      for (const k of [-1, 1]) s.box([x - .02 + k * .09, cy + .075, z + .1], [.03, .04, .012], GOLD, hand, undefined, 5);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const turn: V3 = [-.32, -.3, -.12];
      s.box([x - .11, y + .02, z + .045], [.3, .38, .024], 0x9a6238, hand, turn, 8);
      s.box([x - .118, y + .015, z + .026], [.255, .32, .014], PAPER, hand, turn, 8);
      s.box([x - .095, y + .2, z - .01], [.13, .05, .05], 0xaebbc4, hand, turn, 5);
      s.ball([x - .09, y + .225, z - .016], [.032, .03, .022], 0xd5dee4, hand);
      for (let i = 0; i < 4; i++) s.box([x - .115 + (i % 2) * .012, y + .1 - i * .058, z - .006 + i * .021], [.17 - (i % 3) * .025, .009, .006], i ? 0x6f8794 : 0x2fa292, hand, turn, 5);
    });
    b.extras(.4, .2);
    void INK;
    return b;
  },
  // Rilegge la cartella e annuisce.
  habit(f, t, k) {
    move(f.hands[1], [.17, 1.06, .34], k);
    push(f.wrists[1], [.12 * Math.sin(t * 5), 0, 0], k);
    push(f.head, [.27 + .06 * Math.sin(t * 5), .2, .05], k);
    f.face[4] = lerp(f.face[4], .82, k); f.face[5] = lerp(f.face[5], .014, k); f.face[6] = lerp(f.face[6], -.022, k);
  },
  // Passo svelto e ordinato: la valigetta quasi non oscilla.
  walk(f, p) {
    f.grip = [.8, .8];
    push(f.hands[0], [0, 0, .05 * Math.cos(p)]);
    push(f.hands[1], [.01, .012 * Math.sin(p * 2), -.02]);
    push(f.head, [-.03, 0, -.03 * Math.sin(p)]);
  },
  acts: {
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 6.2));
      f.hips[1] += .15 * h * w; f.feet.forEach((q, i) => { q[1] += .15 * h * w; q[3] += .5 * h; q[2] -= (i ? .12 : 0) * h; });
      move(f.hands[1], [.52, 1.3 + .05 * h, .22]); move(f.poles[1], [1, -.4, .1]); f.wrists[1] = [.1, .25, .22 * Math.sin(t * 12)]; f.grip[1] = 1;
      push(f.hands[0], [-.08, .12 * h, .04]);
      push(f.head, [-.12, 0, .1 * Math.sin(t * 6.2)]);
    },
    // Spunta la voce sulla cartella.
    collect(f, t) {
      move(f.hands[1], [.13, 1.08, .36]); push(f.wrists[1], [0, .16 * Math.sin(t * 14), 0]);
      f.grip[1] = 1; push(f.head, [.2 + .1 * Math.sin(t * 12), .12, 0]); f.hips[1] += .03 * Math.abs(Math.sin(t * 8));
    },
    build(f, t) {
      move(f.hands[1], [.42, 1.12, .3]); push(f.wrists[1], [-.3 * Math.sin(t * 9), 0, -.2]);
      push(f.chest, [.05, .22, 0]); push(f.head, [0, .3, 0]);
    },
    surprise(f) { f.grip[1] = 1; move(f.hands[1], [.22, 1.04, .33]); push(f.hands[0], [-.1, .1, -.02]); push(f.chest, [-.12, 0, 0]); },
    // Stringe la cartella al petto.
    defeat(f, t) { move(f.hands[1], [.05, 1.05, .25]); push(f.head, [.06, .1 * Math.sin(t * 2), 0]); },
  },
};
