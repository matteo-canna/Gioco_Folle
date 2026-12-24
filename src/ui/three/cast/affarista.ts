import { Body, INK, WHITE, mix, skull } from './body';
import { lerp, move, push, type CastDef } from './act';
import { Form, gloss, type V3 } from './sculpt';
import { BROLLY, LOW, buttons, carry, coat, glasses, pocket, shirt, tie } from './wardrobe';

const GREEN = 0x1f6a57, HAIR = 0x4a3428, GREY = 0x9a948e, NEWS = 0xe6e2d6;

export const affarista: CastDef = {
  tempo: 1.17, free: 1,
  gait: { beat: 1.22, stride: .23, lift: .085, bounce: .02, sway: .015, lean: .1, crouch: .01, width: .085, swing: .08 },
  sculpt(look, detail) {
    const { holds, umbrella } = carry(look);
    const b = new Body({
      hip: .74, waist: .92, chest: .97, shoulder: [.245, 1.2], arm: .26, fore: .24, legs: .105, head: 1.65, neck: 1.285,
      skull: skull(.32, .375, .97), skin: 0xf1b792, shade: 0xd28f6c, mouth: .2,
    }, {
      hands: [umbrella ? BROLLY : holds ? [-.36, .98, .3] : LOW[0], holds ? [.44, 1.24, .27] : LOW[1]],
      poles: [[-1, -.5, -.3], [1, -.8, -.1]], lean: 0,
    }, look, detail);
    const { s, chest, head } = b, cloth = b.coat ?? GREEN, dark = mix(cloth, 0x04201c, .4), chalk = mix(cloth, 0xffffff, .22), pin = (_r: number, c: number) => c % 4 === 1 ? chalk : cloth;
    const trunk = new Form([[.64, .2, .16], [.78, .206, .17], [.92, .212, .172, 0, .006], [1.07, .23, .178, 0, .006], [1.17, .222, .16], [1.24, .15, .13], [1.285, .11, .108]]);
    s.loft(trunk, (_r, _c, _x, y) => y < .86 ? cloth : WHITE, b.skirt, { seg: 22, caps: true }); b.neck(.102);
    const outer = new Form([[.6, .264, .212], [.72, .256, .206], [.88, .24, .198, 0, .006], [1.04, .258, .204, 0, .008], [1.16, .256, .182], [1.235, .17, .145], [1.285, .128, .125]], 2.35);
    coat(b, outer, pin, dark, { top: 1.27, gap: (y) => y < .93 ? .03 + Math.max(0, .78 - y) * 1.1 : .03 + (y - .93) * 1.75, hem: () => .61, seg: 72, rows: 8, lapel: { lo: .93, hi: 1.255, w: .56, col: mix(cloth, 0xffffff, .06) } });
    shirt(b, trunk, WHITE, 1.0, 1.27, .09); tie(b, trunk, (r) => r % 3 === 1 ? 0xd9896a : 0xa8323a, 1.235, .98, .038);
    buttons(b, outer, .012, [.83, .92], 0x14332c, .018);
    for (const k of [-1, 1]) pocket(b, outer, k * .165, .8, .058, .04, mix(cloth, dark, .3), dark);
    s.box([.16, 1.105, outer.front(.16, 1.105) + .008], [.062, .03, .012], WHITE, chest, [0, .4, .15], 4);
    for (const i of [0, 1] as const) {
      b.leg(i, pin, [.106, .098, .098, .108, .12], .1); b.shoe(i, gloss(0x5a2f1c), 0x1c100a, { w: .09, l: .18, h: .084 });
      b.armTube(i, pin, [.084, .084, .088, .098, .104], { from: .07, seg: 24 }); b.armTube(i, WHITE, [.077, .075], { from: .03, to: .1, sub: 1 });
      b.fist(i, b.b.skin, { size: 1 });
    }
    b.face({ iris: 0x6a8a94, hair: HAIR, eye: [.05, .055], gap: .128, nose: [.044, .04, .06], noseTint: 0xe5a07c, brow: .019, browTilt: .03, mouth: .085, ears: 1.05, lash: 0x2a1c16 });
    glasses(b, INK, { r: .086, wire: .0125, e: 3.4 });
    // Capelli lisciati all'indietro, tempie grigie, ciuffo alto
    const hat = b.hat === 'straw';
    b.shell((a) => { const q = Math.abs(a); return q < 1.0 ? .215 + .03 * Math.cos(a * 2 + .5) : q < 1.5 ? -.05 : -.17; }, hat ? () => .28 : null, (a, v) => .032 + (hat ? 0 : .03 * Math.sin(v * Math.PI) * (.6 + .4 * Math.cos(a))) + .005 * Math.cos(a * 15), (r, c) => { const a = c / 40 * 6.283, q = Math.min(a, 6.283 - a); return q > 1.0 && q < 2.0 && r < 3 ? GREY : c % 4 ? HAIR : 0x5e4436; }, head, { seg: 40, rows: 8 });
    if (b.hat === 'own' || b.hat === 'none') for (const [dy, dz, r, col] of [[0, 0, .078, HAIR], [.05, -.09, .09, 0x553c2f], [.045, -.2, .09, HAIR]] as const)
      s.tube([[-.24, 1.86 + dy, .16 + dz], [-.15, 1.95 + dy, .235 + dz], [-.01, 1.985 + dy, .25 + dz], [.14, 1.945 + dy, .2 + dz], [.24, 1.85 + dy, .1 + dz]], (u) => r * Math.sin((.1 + .85 * u) * Math.PI) ** .6 + .004, col, head, { seg: 10, rows: 12 });
    if (holds && !umbrella) b.hold(0, (hand, [x, y, z]) => {
      const cx = x - .02, cy = y + .05, cz = z + .1, sheet = (g: number, dx: number, dy: number, col: number) => s.grid(4, 8, (r, c) => { const u = c / 8 - .5, v = r / 4 - .5; return [cx + dx + u * .37 + v * .05, cy + dy + v * .45 + u * .05, cz + g + .055 * Math.cos(u * 3.4) + .02 * v]; }, col, hand);
      sheet(-.03, .012, .02, 0xcfcabb); sheet(-.012, .006, .01, 0xddd8ca); sheet(0, 0, 0, NEWS);
      const line = (u0: number, u1: number, v: number, h: number, col: number) => s.grid(1, 5, (r, c) => { const u = u0 + (u1 - u0) * c / 5, w = v + (r - .5) * h; return [cx + u * .37 + w * .05, cy + w * .45 + u * .05, cz + .005 + .055 * Math.cos(u * 3.4) + .02 * w]; }, col, hand);
      line(-.42, .42, .38, .085, 0x3a3a3c); line(-.42, .42, .29, .012, 0x6b6a66);
      for (let i = 0; i < 8; i++) line(-.42, -.06, .22 - i * .08, .02, 0x9d998d);
      line(.02, .42, .08, .3, 0xaebfc0); for (let i = 0; i < 4; i++) line(.02, .42, -.14 - i * .08, .02, 0x9d998d);
      for (let i = 0; i < 4; i++) line(.07 + i * .085, .12 + i * .085, -.02 + i * .03, .08 + i * .06, 0x3f6f64);
    });
    if (holds) b.hold(1, (hand, [x, y, z]) => {
      const turn: V3 = [-.14, -.3, -.14]; s.box([x - .02, y + .07, z + .075], [.125, .235, .022], gloss(0x23272e), hand, turn, 5); s.box([x - .022, y + .072, z + .088], [.103, .19, .008], gloss(0x7cc0ee), hand, turn, 7); s.box([x - .012, y + .1, z + .093], [.06, .05, .005], 0xd9f0ff, hand, turn, 6);
    });
    b.extras(.375, .2);
    return b;
  },
  // Scorre le quotazioni, poi alza un sopracciglio.
  habit(f, t, k) {
    move(f.hands[1], [.26, 1.2, .4], k); f.grip[1] = k; push(f.head, [.16, .3, 0], k); push(f.wrists[1], [.08 * Math.sin(t * 7), 0, 0], k); f.face[5] = lerp(f.face[5], .016, k); f.face[6] = lerp(f.face[6], -.018 + .01 * Math.sin(t * 7), k); f.face[2] = lerp(f.face[2], .03 * Math.max(0, Math.sin(t * 2)), k);
  },
  // Va di fretta, telefono all'orecchio.
  walk(f, p) { move(f.hands[1], [.36, 1.5, .1]); move(f.poles[1], [1, -.5, 0]); push(f.head, [.02, 0, .1]); f.grip[0] = .7; push(f.hands[0], [0, 0, .04 * Math.cos(p)]); push(f.chest, [0, .06 * Math.sin(p), 0]); f.face[1] = .35 * Math.abs(Math.sin(p)); },
  acts: {
    // Affare fatto: pugno e telefono in alto.
    cheer(f, t, w) { const h = Math.abs(Math.sin(t * 6.4)); f.hips[1] += .11 * h * w; f.feet[0][1] += .11 * h * w; f.feet[1][1] += .28 * h * w; f.feet[1][2] += .1; move(f.hands[1], [.4, 1.6 + .03 * h, .14]); move(f.poles[1], [1, -.3, 0]); f.grip[1] = 1; push(f.hands[0], [-.04, .1 * h, 0]); push(f.head, [-.12, .1, 0]); },
    collect(f, t) { move(f.hands[1], [.25, 1.22, .4]); f.grip[1] = 1; push(f.wrists[1], [.2 * Math.max(0, Math.sin(t * 16)), 0, 0]); push(f.head, [.12, .24, 0]); f.hips[1] += .025 * Math.abs(Math.sin(t * 8)); },
    build(f, t) { move(f.hands[1], [.5, 1.2 + .06 * Math.sin(t * 6), .32]); push(f.chest, [.02, .24, 0]); push(f.head, [0, .22, 0]); f.face[3] = .2; },
    surprise(f) { push(f.hands[0], [-.06, .1, .04]); f.grip[0] = 1; push(f.hands[1], [.04, .1, 0]); push(f.chest, [-.16, 0, 0]); },
    defeat(f) { move(f.hands[1], [.13, 1.42, .36]); move(f.poles[1], [1, -.4, .1]); push(f.head, [.08, 0, 0]); },
  },
};
