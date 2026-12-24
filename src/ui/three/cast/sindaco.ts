import { Body, GOLD, PATENT, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, type V3 } from './sculpt';
import { BROLLY, LOW, buttons, carry, coat, hair, moustache, sash, shirt, tie, topHat } from './wardrobe';

const NAVY = 0x27355f, VEST = 0xcfa75c, SNOW = 0xf1efea, VIOLET = 0x7a4a94;

export const sindaco: CastDef = {
  tempo: .88, free: 0, mood: { open: .75, joy: 1 },
  gait: { beat: .78, stride: .18, lift: .07, bounce: .03, sway: .04, lean: -.09, crouch: .01, width: .13, swing: .05 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .62, waist: .82, chest: .89, shoulder: [.262, 1.13], arm: .25, fore: .23, legs: .12, head: 1.59, neck: 1.215,
      skull: skull(.34, .365, 1.1), skin: 0xf4b896, shade: 0xdc9274, mouth: .215,
    }, {
      hands: [umbrella ? BROLLY : [-.52, .96, .28], holds ? [.42, 1.34, .3] : LOW[1]],
      poles: [[-.8, -.8, -.4], [1, -.6, -.1]], wrists: [[0, .7, -.6], [0, 0, 0]], lean: -.07,
    }, look, detail);
    const { s, torso, skirt } = b, navy = b.coat ?? NAVY, dark = mix(navy, 0x070b1c, .45);
    const belly = new Form([[.56, .23, .2], [.68, .268, .248, 0, .012], [.82, .282, .268, 0, .02], [.96, .27, .24, 0, .014], [1.08, .256, .205], [1.16, .215, .17], [1.225, .125, .12]], 2.25);
    s.loft(belly, VEST, skirt, { seg: 26, caps: true }); b.neck(.115);
    s.seam([[0, .6], [0, .8], [0, 1.02]], belly, .005, 0x8d6a2e, torso, .003); buttons(b, belly, .022, [.72, .8, .88, .95], 0x8d6a2e, .015);
    shirt(b, belly, WHITE, .98, 1.225, .105); tie(b, belly, VIOLET, 1.185, .95, .044);
    const outer = new Form([[.3, .245, .24], ...belly.rings.map(([y, x, z, cx, cz]) => [y, x + .02, z + .02, cx, cz] as const)], 2.25);
    coat(b, outer, navy, dark, { top: 1.2, gap: (y) => y < .84 ? .5 + (.84 - y) * 2 : .5 - (y - .84) * .12, hem: (a) => .74 - .43 * Math.max(0, .15 - Math.cos(a)) ** .6, lining: mix(navy, 0x8f9ac0, .3), lapel: { lo: .86, hi: 1.185, w: .56, col: mix(navy, 0xffffff, .07) } });
    buttons(b, outer, -.165, [.84], GOLD, .021, .02);
    // Fascia tricolore con le frange d'oro
    sash(b, outer, [0x2f9a5a, 0x2f9a5a, 0xfbfaf4, 0xfbfaf4, 0xd0393f, 0xd0393f], [-.18, 1.17], [.25, .73], .12, .034);
    for (let i = 0; i < 3; i++) s.box([.272 + i * .004, .635 - i * .004, .15 - i * .034], [.02, .24, .036], [0x2f9a5a, 0xfbfaf4, 0xd0393f][i], b.hips, [0, .5, 0], 6);
    for (let i = 0; i < 5; i++) s.rod([.272 + i * .003, .52, .166 - i * .024], [.275 + i * .003, .45, .168 - i * .026], .011, .014, GOLD, b.hips, 6);
    for (const i of [0, 1] as const) {
      b.leg(i, (_r, c) => c % 4 ? 0x666a76 : 0x8d92a0, [.112, .104, .106, .118, .132], .1); b.shoe(i, PATENT, 0x0c0c12, { w: .098, l: .175, h: .086 });
      b.armTube(i, navy, [.086, .087, .092, .103, .108], { from: .07, seg: 14 }); b.armTube(i, WHITE, [.081, .079], { from: .03, to: .1, sub: 1 });
      b.fist(i, 0xf7f7f5, { size: 1.05, open: i === 0 });
    }
    b.face({ iris: 0x56789a, hair: SNOW, eye: [.05, .055], gap: .128, nose: [.062, .056, .066], noseTint: 0xe98d76, brow: .025, browTilt: -.03, mouth: .092, blush: 0xea8a78, ears: 1.05, lash: 0x3a2a26 });
    hair(b, SNOW, { front: .27, side: -.09, back: -.18, streak: 0xd8d6d2 }); moustache(b, 0xfcfbf7, { w: .175, r: .04, curl: .025 });
    if (b.hat === 'own') topHat(b, 0x23283a, VIOLET, .36);
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      // Megafono d'ottone: il bocchino guarda la bocca, la tromba guarda la piazza.
      const p = (u: number): V3 => [x - .06 + u * .83, y + .11 + u * .22, z + .07 + u * .5], cone = (u0: number, u1: number, r0: number, r1: number, col: number) => s.tube([p(u0), p((u0 + u1) / 2), p(u1)], (u) => r0 + (r1 - r0) * u ** 1.25, col, hand, { seg: 18, rows: 6 });
      cone(-.12, -.07, .058, .058, 0xc98d22); cone(-.09, .3, .046, .168, GOLD); s.rod(p(.29), p(.312), .186, .186, 0xd99c26, hand, 20); s.rod(p(.3), p(.316), .155, .155, 0x7a4c10, hand, 18); s.ball(p(.3), [.055, .055, .055], GOLD, hand, { seg: 10 });
      s.tube([[p(-.02)[0], p(-.02)[1] - .04, p(-.02)[2]], [x - .02, y - .02, z + .07], [x + .03, y - .1, z + .06], [x + .06, y - .03, z + .085], [p(.12)[0], p(.12)[1] - .07, p(.12)[2]]], .017, 0xb97f1e, hand, { seg: 7 });
    });
    b.extras(.365, .26);
    return b;
  },
  // Comizio: megafono alla bocca, l'altra mano spiega.
  habit(f, t, k) {
    const talk = Math.abs(Math.sin(t * 7)) * (.55 + .45 * Math.sin(t * 2.3));
    push(f.hands[1], [-.03, -.02, .03], k); f.grip[1] = k; push(f.hands[0], [.05 * Math.sin(t * 3.4), .2 + .07 * Math.sin(t * 3.4), .06], k); push(f.head, [-.08, .16, .05 * Math.sin(t * 3.4)], k); push(f.chest, [-.05, .12 * Math.sin(t * 1.7), 0], k);
    f.face[1] = lerp(f.face[1], .25 + .75 * talk, k);
  },
  // Passerella: petto in fuori, saluta la folla.
  walk(f, p) { f.grip[1] = .8; move(f.hands[0], [-.46 + .04 * Math.sin(p), 1.3, .2]); f.wrists[0] = [0, 0, .25 * Math.sin(p)]; push(f.hands[1], [0, -.16, 0]); push(f.head, [-.04, .16 * Math.sin(p * .5), 0]); },
  acts: {
    cheer(f, t, w) {
      const h = Math.abs(Math.sin(t * 5)); f.hips[1] += .08 * h * w; move(f.hands[0], [-.4, 1.48, .1]); move(f.poles[0], [-1, -.3, 0]); move(f.hands[1], [.42, 1.44 + .03 * h, .16]); f.grip[1] = 1; push(f.turn, [0, .22 * Math.sin(t * 2.5), .05 * Math.sin(t * 5)]); push(f.head, [-.14, 0, 0]); f.feet[1][1] += .1 * h * w;
    },
    // Si liscia la fascia.
    collect(f, t) { move(f.hands[0], [.02 + .06 * Math.sin(t * 7), .97 - .05 * Math.sin(t * 7), .38]); push(f.head, [.12, 0, .06]); push(f.hands[1], [0, -.14, 0]); f.hips[1] += .02 * Math.abs(Math.sin(t * 7)); },
    // Inaugura il cantiere.
    build(f, t) { move(f.hands[0], [-.42, 1.18 + .04 * Math.sin(t * 7), .33]); push(f.chest, [0, -.2, 0]); f.face[1] = .4 + .5 * Math.abs(Math.sin(t * 8)); push(f.head, [0, -.14, 0]); },
    surprise(f) { move(f.hands[0], [-.4, 1.32, .28]); push(f.hands[1], [.06, -.12, 0]); push(f.chest, [-.14, 0, 0]); },
    defeat(f) { move(f.hands[1], [.36, .82, .32]); move(f.hands[0], [-.17, 1.3, .4]); },
  },
};
