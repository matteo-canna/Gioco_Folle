import { Body, GOLD, INK, RED, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, gloss, type V3 } from './sculpt';

const CLOTH = 0xf4f6fa, NAVY = 0x18243f, BEARD = 0xf3f1ea, BRASS = gloss(0xc58a34), WOOD = gloss(0x7d4a26);

export const capitano: CastDef = {
  tempo: .94, free: 1,
  gait: { beat: .82, stride: .2, lift: .08, bounce: .03, sway: .085, lean: -.03, crouch: .02, width: .16, swing: .13 },
  sculpt(look, detail) {
    const holds = look.item !== 'empty' && look.item !== 'capeOnly', umbrella = look.accessory === 'acc-ombrello';
    const b = new Body({
      hip: .67, waist: .84, chest: .92, shoulder: [.275, 1.155], arm: .25, fore: .225, legs: .128, head: 1.62, neck: 1.235,
      skull: skull(.355, .385, 1.02), skin: 0xf0b08a, shade: 0xd98d68,
    }, {
      hands: [umbrella ? [-.42, .98, .24] : holds ? [-.24, .86, .345] : [-.45, .74, .05], holds ? [.255, 1.27, .435] : [.45, .74, .05]],
      poles: [[-.9, -.2, -.5], [.95, -.5, -.1]], lean: -.04, feet: [[-.15, 0, .02, 0], [.15, 0, .02, 0]] as unknown as [V3, V3],
    }, look, detail);
    const { s, chest, head, cap } = b, cloth = b.coat ?? CLOTH, fold = mix(cloth, 0x546a92, .34), pants = 0xeef1f6;
    const jacket = new Form([[.545, .305, .25], [.62, .31, .258, 0, .012], [.75, .315, .268, 0, .02], [.9, .3, .252, 0, .014], [1.05, .287, .218], [1.15, .265, .185], [1.225, .16, .14], [1.285, .118, .118]], 2.35);
    s.loft(jacket, cloth, b.skirt, { seg: 28, caps: true });
    s.tube(Array.from({ length: 24 }, (_, i) => jacket.point(i / 24 * Math.PI * 2, .55, .004) as V3), .012, fold, b.skirt, { closed: true, rows: 40, seg: 5 });
    b.neck(.11);
    s.loft([[1.2, .137, .134], [1.29, .124, .124]], cloth, chest, { seg: 18, sub: 1 });
    s.tube(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 6.283; return [Math.sin(a) * .126, 1.292, Math.cos(a) * .126] as V3; }), .009, GOLD, chest, { closed: true, rows: 24, seg: 5 });
    s.seam([[.035, .56], [.035, .7], [.035, .9], [.03, 1.08], [.012, 1.21]], jacket, .007, fold, b.torso, .002);
    for (const y of [.68, .82, .96, 1.1]) { s.ball([0, y, jacket.front(0, y) + .008], [.024, .024, .014], GOLD, b.torso, { seg: 9 }); s.ball([-.005, y + .006, jacket.front(0, y) + .018], [.01, .01, .006], 0xffe69a, b.torso, { seg: 6 }); }
    for (const k of [-1, 1]) {
      const x = k * .155;
      s.patch([[x - .065, .925], [x + .065, .925], [x + .068, 1.045], [x - .068, 1.045]], jacket, .01, mix(cloth, fold, .22), b.torso);
      s.seam([[x - .066, .93], [x, .918], [x + .066, .93]], jacket, .0055, fold, b.torso, .008);
      s.seam([[x - .07, 1.045], [x - .035, 1.018], [x, 1.0], [x + .035, 1.018], [x + .07, 1.045]], jacket, .0065, fold, b.torso, .012);
      s.ball([x, 1.006, jacket.front(x, 1.006) + .018], [.013, .013, .008], GOLD, b.torso, { seg: 7 });
      // Spalline
      s.box([k * .272, 1.272, 0], [.21, .034, .16], INK, chest, [0, 0, -k * .3], 5);
      for (const q of [0, 1, 2]) s.box([k * (.27 + q * .034), 1.279 - q * .0105, 0], [.014, .036, .163], GOLD, chest, [0, 0, -k * .32], 5);
    }
    for (let i = 0; i < 4; i++) s.box([.1 + i * .034, 1.085, jacket.front(.1 + i * .034, 1.085) + .008], [.031, .032, .012], [RED, 0x2c6bb0, GOLD, 0x2f8a56][i], chest, [0, .3, 0], 6);
    for (const i of [0, 1] as const) {
      b.leg(i, pants, [.125, .115, .113, .125, .14], .105);
      const x = (i ? 1 : -1) * b.b.legs;
      s.tube([[x, .12, .13], [x, .3, .122], [x, .5, .13]], .006, 0xc3ccda, b.trouser(i), { seg: 5 });
      b.shoe(i, 0x1b2130, 0x0c0e16, { w: .105, l: .175, h: .092, toe: 0x2b3448 });
      b.armTube(i, cloth, [.1, .099, .1, .112, .118], { from: .03, seg: 14 });
      b.armTube(i, (r) => r % 2 ? GOLD : cloth, [.106, .106, .106, .106], { from: .06, to: .3, sub: 2, seg: 14 });
      b.fist(i, b.b.skin, { size: 1.05 });
    }
    b.face({ iris: 0x4b78a0, hair: 0xe9e6dc, eye: [.052, .058], gap: .128, nose: [.062, .055, .07], noseTint: 0xe89672, brow: .025, browTilt: -.03, mouth: .06, blush: 0xe8907a, ears: 1.05, lash: 0x3a2a26 });
    // Rughe d'espressione
    for (const k of [-1, 1]) for (const q of [0, 1]) s.tube([[k * .232, 1.632 - q * .022, b.b.skull.front(.232, .01) + .006], [k * .272, 1.645 - q * .045, b.b.skull.front(.272, .01) + .006]], .0045, b.b.shade, head, { seg: 5, rows: 2 });
    // Barba piena e baffi
    const wool = (_r: number, c: number) => c % 3 ? BEARD : 0xe8e5dc;
    b.shell(() => -.372, (a) => Math.abs(a) < .75 ? -.225 + .07 * (Math.abs(a) / .75) ** 2 : Math.min(.06, -.155 + (Math.abs(a) - .75) * .33), (a, v) => .045 + .06 * Math.sin(Math.min(1, v * 1.15) * Math.PI) * Math.max(.3, Math.cos(a * .8)), wool, head, { from: -1.72, to: 1.72, seg: 32, rows: 7 });
    s.ball([0, 1.255, .2], [.225, .115, .165], wool, head, { seg: 20, turn: [.3, 0, 0] });
    s.ball([0, 1.215, .27], [.13, .1, .1], wool, head, { seg: 14, turn: [.35, 0, 0] });
    for (const k of [-1, 1]) s.tube([[0, 1.482, .405], [k * .07, 1.468, .425], [k * .15, 1.435, .385], [k * .218, 1.452, .325]], (u) => .042 * Math.sin((.22 + u * .78) * Math.PI) ** .7 + .004, 0xfffdf6, head, { seg: 8, rows: 9 });
    b.shell((a) => Math.abs(a) < 1.35 ? .22 : -.16 - .06 * (Math.abs(a) - 1.35), b.hat !== 'own' ? null : (a) => Math.abs(a) < 1.35 ? .3 : .24, .034, wool, head, { seg: 32, rows: 6 });
    if (b.hat === 'own') {
      // Berretto da ufficiale: fascia blu, visiera lucida, cupola bianca più alta davanti.
      const band = new Form([[1.785, .383, .383, 0, -.008], [1.89, .395, .4, 0, -.01]]);
      s.loft(band, NAVY, cap, { seg: 28, sub: 1 });
      const lift = (z: number) => .07 * (z + .1);
      const crown = new Form([[1.885, .4, .405, 0, -.01], [1.95, .455, .465, 0, -.005], [2.03, .485, .49, 0, 0], [2.085, .44, .445, 0, 0], [2.105, .25, .26], [2.11, .001, .001]]);
      s.grid(14, 32, (r, c) => { const p = crown.at(r / 14 * 5), a = c / 32 * Math.PI * 2, x = p[1] * Math.sin(a), z = p[4] + p[2] * Math.cos(a); return [x, p[0] + lift(z) * (p[0] - 1.885) * 5, z]; }, CLOTH, cap);
      s.tube(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 6.283; return [.486 * Math.sin(a), 2.03 + lift(.49 * Math.cos(a)) * .73, .491 * Math.cos(a)] as V3; }), .009, 0xb9c4d6, cap, { closed: true, rows: 48, seg: 5 });
      s.grid(5, 20, (r, c) => { const a = -1.2 + 2.4 * c / 20, q = [0, .5, 1, 1, .3][r] ?? 0, out = .2 * q * Math.cos(a * .95) ** .7, y = r < 3 ? 0 : -.018; return [(.385 + out * .55) * Math.sin(a), 1.8 + y - out * .36, -.008 + (.385 + out) * Math.cos(a)]; }, gloss(0x141a2b), cap);
      s.tube(Array.from({ length: 9 }, (_, i) => { const a = -1.05 + 2.1 * i / 8, out = .165 * Math.cos(a * .95) ** .7; return [(.385 + out * .55) * Math.sin(a), 1.807 - out * .3, (.385 + out) * Math.cos(a)] as V3; }), .009, GOLD, cap, { seg: 5, rows: 20 });
      s.tube(Array.from({ length: 11 }, (_, i) => { const a = -1.35 + 2.7 * i / 10; return [.4 * Math.sin(a), 1.822, .4 * Math.cos(a) - .004] as V3; }), .0155, GOLD, cap, { seg: 6, rows: 22 });
      for (const k of [-1, 1]) s.ball([k * .392, 1.822, .09], [.022, .022, .022], GOLD, cap, { seg: 8 });
      const z = .455, y = 1.945;
      s.ball([0, y, z - .02], [.088, .1, .03], NAVY, cap, { turn: [-.2, 0, 0], seg: 16 });
      for (const k of [-1, 1]) s.tube([[k * .01, y - .078, z + .014], [k * .06, y - .045, z + .012], [k * .068, y + .02, z + .002]], (u) => .014 - .008 * u, GOLD, cap, { seg: 5 });
      s.rod([0, y + .052, z - .002], [0, y - .05, z + .018], .008, .008, GOLD, cap, 6); s.ball([0, y + .066, z - .004], [.014, .014, .01], GOLD, cap, { seg: 7 });
      s.rod([-.026, y + .03, z + .006], [.026, y + .03, z + .006], .007, .007, GOLD, cap, 6);
      s.tube([[-.036, y - .022, z + .014], [0, y - .054, z + .02], [.036, y - .022, z + .014]], .008, GOLD, cap, { seg: 5 });
    } else if (b.hat === 'none') s.ball([0, 1.93, -.03], [.27, .1, .25], wool, head, { seg: 18 });
    if (holds) {
      // La pipa resta fra i baffi: la mano la accompagna, non la porta via.
      s.tube([[.085, 1.418, .375], [.14, 1.405, .43], [.2, 1.372, .475], [.255, 1.352, .492]], (u) => .0105 + .011 * u, (r) => r < 3 ? 0x1e1512 : WOOD, head, { seg: 7, rows: 9 });
      s.loft([[1.335, .03, .03, .262, .5], [1.355, .046, .046, .262, .5], [1.4, .05, .05, .262, .5], [1.432, .044, .044, .262, .5]], WOOD, head, { seg: 12 });
      s.ball([.262, 1.428, .5], [.036, .012, .036], 0x2a1610, head, { seg: 10 });
      if (!umbrella) b.hold(0, (hand, [x, y, z]) => {
        // Cannocchiale d'ottone in tre pezzi, di traverso sulla pancia
        const p = (u: number): V3 => [x + .02 + u * .8, y - .045 + u * .74, z + .075 - Math.abs(u) * .06];
        s.rod(p(-.36), p(-.1), .066, .056, WOOD, hand, 14); s.rod(p(-.12), p(.12), .05, .046, BRASS, hand, 14); s.rod(p(.1), p(.27), .037, .034, 0xdca34a, hand, 14);
        for (const [u, r] of [[-.365, .073], [-.11, .061], [.11, .051], [.27, .046]] as const) s.rod(p(u - .014), p(u + .014), r, r, GOLD, hand, 14);
        s.ball(p(-.384), [.05, .05, .05], 0x9fd8e0, hand, { seg: 9 });
      });
    }
    b.extras(.385, .24);
    void WHITE;
    return b;
  },
  // Alza il cannocchiale e punta l'orizzonte, con gli occhi stretti.
  habit(f, t, k) {
    move(f.hands[0], [-.36, 1.3, .37], k); move(f.poles[0], [-1, -.5, 0], k); move(f.wrists[0], [-0.38, 0.88, -0.76], k); f.grip[0] = k;
    push(f.chest, [-.03, .3 * Math.sin(t * 1.7), 0], k);
    push(f.head, [-.06, -.42 + .12 * Math.sin(t * 1.7), .06], k);
    f.face[3] = lerp(f.face[3], .5, k); f.face[4] = lerp(f.face[4], .72, k);
  },
  // Andatura da ponte di nave: gambe larghe e corpo che dondola.
  walk(f, p) {
    f.grip[0] = .6;
    const roll = Math.sin(p);
    push(f.turn, [0, 0, .13 * roll]); push(f.chest, [0, .12 * roll, -.05 * roll]); push(f.head, [0, 0, -.09 * roll]);
    move(f.hands[1], [.46, .78, .14 * Math.cos(p)], .92);
  },
  acts: {
    // Saluto militare, poi la risata scuote la pancia.
    cheer(f, t, w) {
      const laugh = Math.sin(t * 17) * .5 + .5;
      move(f.hands[1], [.3, 1.63, .27]); move(f.poles[1], [1, .1, 0]);
      push(f.hands[0], [-.06, .12 + .06 * Math.sin(t * 8), .02]);
      push(f.chest, [-.13 + .05 * laugh, 0, 0]); f.hips[1] += .035 * laugh * w; push(f.turn, [0, 0, .07 * Math.sin(t * 5)]); push(f.head, [-.1, 0, .05]);
    },
    collect(f, t) {
      move(f.hands[0], [-.32, 1.2, .4]); push(f.wrists[0], [0, .5 * Math.sin(t * 9), 0]);
      push(f.head, [.05 * Math.sin(t * 14), -.15, 0]); f.hips[1] += .04 * Math.abs(Math.sin(t * 8));
    },
    build(f, t) { move(f.hands[0], [-.3, 1.22 + .05 * Math.sin(t * 9), .5]); move(f.wrists[0], [.5, -.5, .3]); push(f.chest, [.08, .2, 0]); },
    surprise(f) { move(f.hands[1], [.48, 1.38, .22]); push(f.chest, [-.16, 0, 0]); push(f.hands[0], [-.12, .08, 0]); },
    defeat(f) { move(f.hands[1], [.12, .82, .33]); push(f.head, [-.16, 0, 0]); },
  },
};
