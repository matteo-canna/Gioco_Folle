import { Body, GOLD, INK, RED, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type Paint, type V3 } from './sculpt';

const DENIM = 0x2f6ba6, SHIRT = 0xe98a24, HELMET = 0xf9bb1c, HAIR = 0x5e3420, GLOVE = 0xb38a35, LEATHER = 0x8d5529, BOOT = 0x935a2c, STEEL = 0xa8b2bb;

export const muratore: CastDef = {
  tempo: .91, free: 1,
  gait: { beat: .86, stride: .21, lift: .16, bounce: .06, sway: .055, lean: .08, crouch: .02, width: .14, swing: .12 },
  sculpt(look, detail) {
    const holds = look.item !== 'empty' && look.item !== 'capeOnly', umbrella = look.accessory === 'acc-ombrello';
    const b = new Body({
      hip: .65, waist: .83, chest: .9, shoulder: [.268, 1.14], arm: .24, fore: .225, legs: .128, head: 1.61, neck: 1.225,
      skull: skull(.36, .385, .98), skin: 0xf2b083, shade: 0xd98c60,
    }, {
      hands: [umbrella ? [-.42, .98, .24] : holds ? [-.49, 1.06, .25] : [-.45, .73, .05], holds ? [.34, .86, .27] : [.45, .73, .05]],
      poles: [[-.7, -.8, -.3], [1, -.1, -.6]], feet: [[-.15, 0, .02], [.15, 0, .02]],
    }, look, detail);
    const { s, chest, head, cap } = b, jean = b.coat ?? DENIM, dark = mix(jean, 0x0f2038, .38), pale = mix(jean, 0xffffff, .22);
    // Camicia a quadri: le righe si incrociano sulle maglie della superficie.
    const base = SHIRT, plaid: Paint = (r, c) => r % 4 === 1 && c % 4 === 1 ? 0xa34c12 : r % 4 === 1 || c % 4 === 1 ? 0xc9691a : r % 4 === 3 || c % 4 === 3 ? 0xf7ad48 : base;
    const trunk = new Form([[.56, .265, .215], [.7, .272, .225, 0, .008], [.83, .262, .214, 0, .008], [.98, .268, .2], [1.12, .262, .175], [1.2, .165, .14], [1.25, .115, .112]], 2.35);
    s.loft(trunk, plaid, b.skirt, { seg: 40, sub: 4, caps: true });
    b.neck(.112);
    for (const k of [-1, 1]) s.grid(3, 4, (r, c) => { const u = c / 4, v = r / 3; return [k * (.018 + .11 * u), 1.262 - .085 * v - .02 * u + (1 - v) * .012, .105 + .062 * v * (1 - .3 * u) - .07 * u * u]; }, mix(base, 0xffffff, .12), chest);
    s.ball([0, 1.19, .118], [.034, .045, .02], b.b.skin, chest);
    // Salopette
    s.loft(new Form([[.54, .28, .23], [.7, .285, .238, 0, .008], [.84, .274, .226, 0, .008]], 2.35), jean, b.skirt, { seg: 28, sub: 3 });
    const front = new Form(trunk.rings.map(([y, rx, rz, x, z]) => [y, rx + .012, rz + .012, x, z] as const), 2.35);
    s.patch([[-.185, .8], [.185, .8], [.145, 1.07], [-.145, 1.07]], front, .014, jean, b.torso, { n: 8 });
    s.seam([[-.18, .82], [-.144, 1.065], [0, 1.068], [.144, 1.065], [.18, .82]], front, .006, pale, b.torso, .015);
    s.patch([[-.075, .905], [.075, .905], [.08, 1.015], [-.08, 1.015]], front, .025, mix(jean, dark, .3), b.torso, { n: 4 });
    s.seam([[-.08, 1.012], [-.074, .908], [.074, .908], [.08, 1.012]], front, .0045, pale, b.torso, .026);
    for (const k of [-1, 1]) {
      const strap = [[k * .12, 1.03, front.front(.12, 1.03) + .022], [k * .145, 1.12, front.front(.145, 1.12) + .016], [k * .158, 1.215, .045], [k * .14, 1.215, -.07], [k * .1, 1.08, front.front(.1, 1.08, true) - .012], [k * .04, .84, front.front(.04, .84, true) - .008]] as V3[];
      s.tube(strap, .033, jean, chest, { seg: 8, rows: 16, flat: .42 });
      s.box([k * .122, 1.045, front.front(.122, 1.045) + .038], [.062, .052, .016], GOLD, chest, [0, k * .3, 0], 6);
      s.box([k * .122, 1.045, front.front(.122, 1.045) + .046], [.034, .026, .012], jean, chest, [0, k * .3, 0], 6);
    }
    // Cintura degli attrezzi
    s.loft(new Form([[.735, .297, .25, 0, .008], [.8, .29, .243, 0, .008]], 2.35), LEATHER, b.torso, { seg: 28, sub: 1 });
    s.box([0, .768, .262], [.105, .082, .025], 0xd8c08a, b.torso, undefined, 6); s.box([0, .768, .272], [.06, .044, .02], LEATHER, b.torso, undefined, 6);
    for (const k of [-1, 1]) {
      const x = k * .262, z = .16, tone = mix(LEATHER, 0xffffff, .1);
      s.box([x, .665, z], [.13, .17, .1], tone, b.hips, [0, k * .75, 0], 4.5); s.box([x + k * .008, .728, z + .01], [.136, .055, .108], mix(LEATHER, INK, .22), b.hips, [0, k * .75, 0], 4.5);
      if (k < 0) {
        for (const [i, col] of [RED, 0x2f9455, GOLD].entries()) { const q: V3 = [x - .035 + i * .035, .75, z + .03 - i * .014]; s.rod(q, [q[0] - .005, .84 - i * .012, q[2]], .015, .013, col, b.hips, 7); }
        s.rod([x - .055, .73, z - .035], [x - .07, .86, z - .035], .01, .01, STEEL, b.hips, 6); s.box([x - .072, .87, z - .035], [.05, .03, .028], STEEL, b.hips);
      }
    }
    for (const i of [0, 1] as const) {
      const k = i ? 1 : -1, x = k * b.b.legs;
      b.leg(i, jean, [.128, .122, .122, .132, .142], .15);
      s.loft([[.125, .138, .144, x], [.195, .134, .14, x]], pale, b.trouser(i), { seg: 14, sub: 1 });
      s.patch([[x - .055, .29], [x + .055, .285], [x + .05, .385], [x - .05, .39]], new Form([[.15, .126, .134, x], [.6, .13, .138, x]]), .008, mix(jean, dark, .35), b.trouser(i));
      b.shoe(i, BOOT, 0x40250f, { w: .118, l: .19, h: .108, toe: 0xa86a35 });
      s.loft([[.09, .1, .11, x, -.012], [.16, .108, .115, x, -.008]], BOOT, b.legs[i].foot, { seg: 12, sub: 1 });
      for (const q of [0, 1]) s.rod([x - .035, .128 - q * .022, .1 + q * .038], [x + .035, .128 - q * .022, .1 + q * .038], .007, .007, 0xe7cf9a, b.legs[i].foot, 5);
      b.armTube(i, b.b.skin, [.068, .076, .084], { from: .02, to: .5 });
      b.armTube(i, plaid, [.099, .104, .11, .116], { from: .42, seg: 20, sub: 3 });
      b.armTube(i, mix(base, 0xffffff, .16), [.109, .109], { from: .4, to: .5, sub: 1, seg: 14 });
      b.fist(i, GLOVE, { size: 1.16, cuff: mix(GLOVE, 0x3d2508, .28) });
    }
    b.face({ iris: 0x6b3a1c, hair: HAIR, eye: [.058, .069], gap: .13, nose: [.062, .054, .064], noseTint: 0xeb9d72, brow: .021, browTilt: .01, mouth: .1, blush: 0xee9c74, ears: 1.08, lash: 0x36201a });
    b.shell((a) => Math.abs(a) < 1.05 ? .2 + .035 * Math.cos(a * 5) : Math.abs(a) < 1.5 ? -.03 : -.17, b.hat !== 'own' ? null : () => .3, .034, (_r, c) => c % 4 ? HAIR : mix(HAIR, 0xb5733f, .3), head, { seg: 34, rows: 7 });
    if (b.hat === 'none') for (const [x, y, z, r] of [[-.12, 1.94, .2, .1], [.02, 1.97, .21, .11], [.15, 1.93, .18, .09]] as const) s.ball([x, y, z], [r * 1.2, r * .72, r], HAIR, head, { turn: [.3, 0, -x * 2] });
    if (b.hat === 'own') {
      const shell = new Form([[1.79, .405, .425], [1.89, .402, .422], [2.0, .365, .38], [2.09, .26, .275], [2.13, .12, .13], [2.137, .001, .001]]);
      s.loft(shell, HELMET, cap, { seg: 28, sub: 3 });
      // Falda, più lunga sul davanti
      s.grid(4, 32, (r, c) => { const a = c / 32 * Math.PI * 2, f = Math.max(0, Math.cos(a)) ** 2, w = [0, 1, 1.03, .1, 0][r] * (.05 + .1 * f), y = 1.79 + [.022, .004, -.02, -.022, -.022][r] - .035 * f * [0, 1, 1, 0, 0][r]; return [(.402 + w) * Math.sin(a), y, (.422 + w) * Math.cos(a)]; }, mix(HELMET, 0xd27d00, .22), cap);
      for (const x of [-.13, 0, .13]) {
        const w = x ? .85 : 1, path = Array.from({ length: 9 }, (_, i) => { const u = -.86 + 1.72 * i / 8, q = Math.cos(u * Math.PI / 2); return [x * (1 - .25 * q), 1.875 + .268 * q ** .72 * w, .425 * Math.sin(u * Math.PI / 2)] as V3; });
        s.tube(path, x ? .02 : .034, x ? mix(HELMET, 0xffffff, .24) : mix(HELMET, 0xffffff, .12), cap, { seg: 7, rows: 20 });
      }
      for (const k of [-1, 1]) s.box([k * .4, 1.835, .07], [.035, .06, .1], mix(HELMET, 0xd27d00, .3), cap, undefined, 4);
    }
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      // Martello da carpentiere, tenuto dritto
      const o = [x + .01, y, z + .085], up = (u: number, dx = 0, dz = 0): V3 => [o[0] + u * -.16 + dx, o[1] + u, o[2] + u * .1 + dz];
      s.tube([up(-.17), up(-.05), up(.12), up(.36)], (u) => .031 - .008 * Math.sin(u * Math.PI), (r) => r < 5 ? 0x5f3317 : 0x9a5a2a, hand, { seg: 9, rows: 10 });
      s.box(up(.375), [.085, .085, .075], STEEL, hand, [0, 0, .15], 4);
      s.rod(up(.375, -.02), up(.36, -.115), .036, .04, STEEL, hand, 12); s.rod(up(.36, -.11), up(.355, -.15), .055, .055, 0xc9d2d9, hand, 14);
      for (const k of [-1, 1]) s.tube([up(.38, .02, k * .012), up(.385, .1, k * .024), up(.345, .165, k * .036), up(.29, .195, k * .044)], (u) => .031 - .02 * u, STEEL, hand, { seg: 7 });
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      for (const [i, dy, dz, turn] of [[0, .035, .06, .12], [1, -.055, .07, -.04], [2, -.005, -.02, .05]] as const) {
        const p = (u: number): V3 => [x + u, y - .03 + dy + u * turn * 1.6, z + dz + .04 - u * .12];
        s.rod(p(-.27), p(.24), .047, .047, i === 1 ? 0xeadfbd : 0xf4ecd2, hand, 12);
        for (const u of [-.272, .242]) { s.rod(p(u - .003), p(u + .003), .04, .04, 0xcdbd90, hand, 12); s.rod(p(u - .006), p(u + .006), .021, .021, 0x8f7d54, hand, 8); }
        s.rod(p(-.12), p(-.1), .05, .05, 0x3b82bd, hand, 12);
      }
    });
    b.extras(.385, .22);
    return b;
  },
  // Si rigira il martello e controlla il lavoro.
  habit(f, t, k) {
    push(f.hands[0], [.04, .08 * Math.sin(t * 5) + .05, .05], k); push(f.wrists[0], [0, 1.3 * Math.sin(t * 5), .2], k);
    push(f.head, [-.12, -.32, .04], k); push(f.chest, [0, -.1, 0], k);
    f.face[2] = lerp(f.face[2], .022, k);
  },
  // Passo pesante: le ginocchia salgono e le spalle seguono.
  walk(f, p) {
    f.grip = [.7, 1];
    const stomp = Math.max(0, -Math.cos(p * 2)) ** 3;
    push(f.chest, [.05 * stomp, .2 * Math.sin(p), 0]); push(f.hands[0], [0, .05 * Math.sin(p * 2), .06 * Math.cos(p)]);
    push(f.head, [.05 * stomp, -.1 * Math.sin(p), 0]);
  },
  acts: {
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 5.4));
      f.hips[1] += .2 * h * w; f.feet.forEach((q) => { q[1] += .2 * h * w; q[0] *= 1 + .25 * h; q[3] += .4 * h; });
      move(f.hands[0], [-.47, 1.42 + .08 * h, .16]); move(f.poles[0], [-1, -.5, -.1]); f.grip[0] = 1; f.wrists[0] = [0, 0, .25 * Math.sin(t * 10.8)]; push(f.hands[1], [.05, .1 * h, 0]); push(f.head, [-.14, 0, .06 * Math.sin(t * 5.4)]);
    },
    // Due colpetti sul caschetto.
    collect(f, t) {
      const tap = Math.max(0, Math.sin(t * 14));
      f.grip[0] = 1; move(f.hands[0], [-.46, 1.3 + .06 * tap, .26]); push(f.head, [.08 * tap, -.12, -.06]); f.hips[1] += .03 * tap;
    },
    // Martellate vere: carica lenta, colpo secco.
    build(f, t) {
      const u = (t * 2.6) % 1, k = u < .55 ? Math.sin(u / .55 * Math.PI / 2) : Math.cos(Math.min(1, (u - .55) / .16) * Math.PI / 2);
      move(f.hands[0], [-.3, lerp(.84, 1.46, k), lerp(.47, .16, k)]); move(f.poles[0], [-1, -.3, -.2]); move(f.wrists[0], [lerp(.5, -.5, k), 0, 0]);
      push(f.chest, [lerp(.34, -.08, k), -.12, 0]); push(f.head, [.12, -.1, 0]); f.hips[1] -= .05 * (1 - k); f.face[3] = .5;
    },
    surprise(f) { push(f.hands[0], [-.02, .2, -.05]); f.grip[0] = 1; push(f.chest, [-.15, 0, 0]); push(f.hands[1], [.08, .08, .04]); },
    defeat(f) { move(f.hands[0], [-.4, .72, .2]); push(f.head, [-.12, 0, .06]); },
  },
};
