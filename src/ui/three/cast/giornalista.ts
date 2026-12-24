import { Euler, Vector3 } from 'three';
import { Body, GLASS, GOLD, INK, STEEL, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, gloss, type V3 } from './sculpt';
import { BROLLY, LOW, belt, buttons, carry, coat, collar, fedora, strap } from './wardrobe';

const TRENCH = 0xcfae7c, HAIR = 0x4e3023, TROUSER = 0x5a5044, BAG = 0x8a5230;

export const giornalista: CastDef = {
  tempo: 1.2, free: 1,
  gait: { beat: 1.16, stride: .22, lift: .1, bounce: .03, sway: .055, lean: .09, crouch: .01, width: .06, swing: .06 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .75, waist: .94, chest: .97, shoulder: [.202, 1.18], arm: .25, fore: .235, legs: .094, head: 1.67, neck: 1.295,
      skull: skull(.328, .38, .85), skin: 0xf5c0a0, shade: 0xda9676,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.16, 1.02, .34] : LOW[0], holds ? [.34, 1.1, .3] : LOW[1]],
      poles: [[-1, -.6, -.2], [1, -.6, -.3]],
    }, look, detail, { tail: [0, 1.62, -.24] });
    const { s, chest, head, cap } = b, cloth = b.coat ?? TRENCH, fold = mix(cloth, 0x5a3a18, .4), light = mix(cloth, 0xffffff, .035);
    const blouse = new Form([[.66, .172, .14], [.78, .182, .145], [.92, .158, .135], [1.04, .175, .162, 0, .008], [1.12, .185, .16], [1.19, .175, .135], [1.255, .11, .1], [1.29, .085, .083]]);
    s.loft(blouse, (_r, _c, _x, y) => y < .9 ? TROUSER : 0xf4f7fb, b.skirt, { seg: 22, sub: 3, caps: true }); belt(b, blouse, BAG, .9, .035);
    s.patch([[-.012, 1.17], [.012, 1.17], [.062, 1.285], [-.062, 1.285]], blouse, .007, b.b.skin, chest); collar(b, 0xffffff, 1.275, .082); buttons(b, blouse, 0, [.98, 1.05, 1.12], 0xcfd8e2, .01);
    b.neck(.08);
    const outer = new Form([[.44, .272, .222], [.6, .25, .205], [.78, .225, .183], [.93, .2, .172], [1.05, .214, .186, 0, .006], [1.16, .222, .17], [1.235, .155, .135], [1.285, .115, .112]], 2.25);
    coat(b, outer, cloth, fold, { top: 1.265, gap: (y) => y < .92 ? .46 + (.92 - y) * .28 : .46 + (y - .92) * .3, hem: () => .45, lapel: { lo: .96, hi: 1.25, w: .66, col: light } });
    for (const k of [-1, 1]) { buttons(b, outer, k * .15, [.72, .84], 0x7a5326, .017, .006); s.box([k * .2, 1.262, 0], [.13, .024, .08], light, chest, [0, 0, -k * .38], 5); }
    for (const i of [0, 1] as const) {
      const x = (i ? 1 : -1) * b.b.legs; b.leg(i, TROUSER, [.078, .076, .08, .092, .102], .15);
      s.loft([[.05, .045, .05, x, -.01], [.17, .05, .054, x]], b.b.skin, b.legs[i].calf, { seg: 9 });
      b.shoe(i, gloss(0x33231f), 0x140d0b, { w: .07, l: .15, h: .07 }); s.rod([x, .0, -.07], [x, .055, -.07], .016, .024, 0x140d0b, b.legs[i].foot, 7);
      b.armTube(i, cloth, [.075, .074, .077, .085, .09], { from: .07, seg: 14 }); b.armTube(i, light, [.085, .083], { from: .06, to: .15, sub: 1 });
      b.fist(i, b.b.skin, { size: .86 });
    }
    b.face({ iris: 0x6a3f20, hair: 0x3a2118, eye: [.063, .074], gap: .13, lashes: true, lash: 0x23130f, nose: [.034, .031, .036], brow: .013, browTilt: -.04, lips: 0xc8544a, mouth: .078, blush: 0xec9078, ears: .85 });
    for (const k of [-1, 1]) s.ball([k * .322, 1.555, .02], [.02, .022, .02], 0xf5f0e4, head, { seg: 8 });
    // Capelli lunghi e mossi, divisi di lato
    const hatted = b.hat === 'own' || b.hat === 'straw', lock = mix(HAIR, 0xa8683f, .2), paint = (_r: number, c: number) => c % 5 === 2 ? lock : HAIR;
    b.shell((a) => { const q = Math.abs(a); return q < 1.15 ? .19 + .05 * Math.cos(a * 2.2 + .6) - .1 * Math.max(0, q - .75) : -.12; }, hatted ? () => .27 : null, (a, v) => .036 + .016 * Math.sin(v * Math.PI) + .005 * Math.cos(a * 12), paint, head, { seg: 38, rows: 7 });
    s.grid(9, 26, (r, c) => {
      const a = 1.12 + (Math.PI * 2 - 2.24) * c / 26, v = r / 9, y = 1.2 + .5 * (1 - v) + .02 * Math.cos(a * 5), side = Math.abs(Math.sin(a)), w = .06 * Math.sin((1 - v) * 0) + .035 * Math.sin(v * 7 + side * 2);
      const rr = .36 + .035 * Math.sin(v * Math.PI) + w * .6 - .07 * v ** 3; return [Math.sin(a) * rr * 1.02, y, Math.cos(a) * rr * .96 - .03];
    }, paint, (_x, y) => { const k = Math.min(1, Math.max(0, (1.66 - y) / .4)); return [[head, 1 - k], [b.tail, k]]; });
    for (const k of [-1, 1]) { s.tube([[k * .315, 1.78, .14], [k * .355, 1.62, .1], [k * .335, 1.45, .1], [k * .375, 1.3, .08], [k * .33, 1.2, .1]], (u) => .058 * Math.sin((.2 + .8 * u) * Math.PI) ** .5 + .006, k < 0 ? HAIR : lock, head, { seg: 9, rows: 14 }); }
    if (b.hat === 'own') { fedora(b, mix(cloth, 0x9a7040, .15), 0x5f4028);
      // Cartellino PRESS infilato nel nastro
      const tilt: V3 = [-.12, -.35, .12], at = (u: number, v: number): V3 => { const q = new Vector3(u, v, .008).applyEuler(new Euler(...tilt)); return [q.x - .135, q.y + 1.94, q.z + .33]; };
      s.box([-.135, 1.94, .33], [.215, .105, .012], WHITE, cap, [...tilt], 10);
      const P = [[0, -1], [0, 1], [1, .9], [1, .1], [0, 0]], S = [[1, .85], [.2, 1], [0, .55], [1, -.4], [.8, -1], [0, -.85]];
      const letters = [[P], [P, [[.35, 0], [1, -1]]], [[[1, 1], [0, 1], [0, -1], [1, -1]], [[0, 0], [.8, 0]]], [S], [S]];
      letters.forEach((lines, i) => lines.forEach((line) => { for (let q = 1; q < line.length; q++) s.rod(at(-.09 + i * .038 + line[q - 1][0] * .025, line[q - 1][1] * .03), at(-.09 + i * .038 + line[q][0] * .025, line[q][1] * .03), .0042, .0042, INK, cap, 5); }));
    }
    if (holds) {
      strap(b, outer, mix(BAG, INK, .25), [.14, 1.19], [-.22, .74], .013);
      const t: V3 = [0, -.7, 0]; s.box([-.27, .7, .09], [.19, .16, .09], BAG, b.hips, t, 5); s.box([-.274, .735, .098], [.2, .09, .096], mix(BAG, 0xc98a50, .35), b.hips, t, 5); s.box([-.303, .69, .132], [.028, .036, .012], GOLD, b.hips, t, 5);
    }
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const cx = x + .13, cy = y + .015, cz = z + .06, black = gloss(0x24272d);
      s.box([cx, cy, cz], [.25, .16, .08], black, hand, undefined, 6); s.box([cx, cy + .066, cz], [.254, .034, .084], STEEL, hand, undefined, 6); s.box([cx, cy + .1, cz], [.09, .06, .07], STEEL, hand, undefined, 4); s.box([cx, cy + .1, cz + .035], [.06, .036, .012], GLASS, hand, undefined, 6);
      s.rod([cx, cy - .008, cz + .03], [cx, cy - .008, cz + .1], .068, .062, 0x353a42, hand, 18); s.rod([cx, cy - .008, cz + .09], [cx, cy - .008, cz + .108], .066, .066, STEEL, hand, 18); s.ball([cx, cy - .008, cz + .103], [.05, .05, .018], gloss(0x2f6fb0), hand, { seg: 12 }); s.ball([cx - .016, cy + .012, cz + .118], [.013, .013, .005], 0xffffff, hand, { seg: 7 });
      s.rod([cx - .085, cy + .08, cz], [cx - .085, cy + .102, cz], .016, .016, 0xc8433c, hand, 9); s.rod([cx + .085, cy + .08, cz], [cx + .085, cy + .105, cz], .022, .022, 0x6a727a, hand, 10);
      s.tube([[cx - .125, cy + .05, cz], [cx - .15, cy - .05, cz - .02], [cx - .08, cy - .16, cz + .01], [cx + .06, cy - .165, cz + .01], [cx + .15, cy - .05, cz - .02], [cx + .125, cy + .05, cz]], .0085, BAG, hand, { seg: 5, rows: 18 });
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const t: V3 = [-.2, -.25, -.12], cx = x + .05, cy = y - .02, cz = z + .085; s.box([cx, cy, cz - .012], [.2, .24, .018], BAG, hand, t, 9); s.box([cx, cy, cz + .004], [.185, .222, .018], 0xfaf7ec, hand, t, 9);
      for (let i = 0; i < 5; i++) { s.box([cx - .004 + (i % 2) * .008, cy + .065 - i * .034, cz + .002 + i * .007], [.13 - (i % 3) * .02, .006, .012], 0x8b98a6, hand, t, 6); s.tube([[cx - .062 + i * .036, cy + .1, cz - .035], [cx - .058 + i * .036, cy + .14, cz - .03], [cx - .06 + i * .036, cy + .1, cz - .008]], .005, STEEL, hand, { seg: 5, rows: 5 }); }
      const p = (u: number): V3 => [x - .035 + u * .32, y + .02 + u * .92, z + .07 + u * .1]; s.rod(p(-.08), p(.17), .015, .015, GOLD, hand, 6); s.rod(p(.17), p(.195), .0155, .0155, STEEL, hand, 6); s.rod(p(.195), p(.225), .015, .014, 0xe77f92, hand, 6); s.rod(p(-.08), p(-.125), .015, .002, 0xe8cfa0, hand, 6);
    });
    b.extras(.38, .2);
    return b;
  },
  // Inquadra e scatta: due foto di fila.
  habit(f, t, k) { const snap = Math.max(0, Math.sin(t * 5)) ** 8; move(f.hands[0], [-.13, 1.42, .43], k); move(f.poles[0], [-1, -.6, 0], k); f.grip[0] = k; push(f.head, [.05 - .06 * snap, 0, -.08], k); push(f.chest, [.04, .16 * Math.sin(t * 1.2), 0], k); f.face[4] = lerp(f.face[4], .6, k); },
  // Rincorre la notizia con passo in linea e anche in movimento.
  walk(f, p) { push(f.turn, [0, .1 * Math.sin(p), .06 * Math.sin(p)]); push(f.chest, [0, 0, -.07 * Math.sin(p)]); f.grip = [.7, .7]; push(f.hands[1], [.03, .02 * Math.sin(p * 2), .05]); push(f.head, [-.02, .12 * Math.sin(p * .5), 0]); },
  acts: {
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 6.6)); f.hips[1] += .13 * h * w; f.feet.forEach((q, i) => { q[1] += .13 * h * w; if (i) { q[2] -= .16 * h; q[3] += .8 * h; } }); move(f.hands[1], [.36, 1.52 + .03 * h, .14]); move(f.poles[1], [1, -.4, 0]); f.grip[1] = 1; push(f.hands[0], [-.03, .08 * h, 0]); push(f.head, [-.12, 0, .09 * Math.sin(t * 6.6)]); },
    // Prende appunti in fretta.
    collect(f, t) { move(f.hands[1], [.18, 1.12, .37]); f.grip[1] = 1; push(f.wrists[1], [0, 0, .12 * Math.sin(t * 26)]); push(f.head, [.2, .2, 0]); f.hips[1] += .02 * Math.abs(Math.sin(t * 8)); },
    build(f, t) { move(f.hands[0], [-.13, 1.4, .43]); f.grip[0] = 1; push(f.chest, [.1, .2 * Math.sin(t * 3), 0]); f.face[4] = .6; },
    surprise(f) { move(f.hands[0], [-.2, 1.22, .38]); f.grip[0] = 1; push(f.hands[1], [.08, .16, 0]); push(f.chest, [-.14, 0, 0]); },
    defeat(f) { move(f.hands[0], [-.16, .92, .35]); move(f.hands[1], [.14, 1.36, .37]); move(f.poles[1], [1, -.5, .1]); },
  },
};
