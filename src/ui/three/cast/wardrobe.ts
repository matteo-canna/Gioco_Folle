import type { Appearance } from '../../../engine';
import { Body, GOLD, INK, mix } from './body';
import { Form, type Paint, type Skin, type V3 } from './sculpt';

// Capi e accessori che più personaggi condividono: cambiano misure, colori e portamento.
export const LOW: [V3, V3] = [[-.44, .74, .05], [.44, .74, .05]];
export const BROLLY: V3 = [-.42, .98, .24];
export function carry(look: Appearance) {
  const holds = look.item !== 'empty' && look.item !== 'capeOnly';
  return { holds, umbrella: look.accessory === 'acc-ombrello' };
}
export const around = (n: number, f: (a: number) => V3) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2));
const fit = (b: Body, q: number, g: number) => { const [, x, z] = b.b.skull.level(q); return [x + g, z + g]; };

// Falda: larghezza e curvatura cambiano con la direzione (0 = davanti).
export function brim(b: Body, y: number, rx: number, rz: number, wide: (a: number) => number, lift: (a: number) => number, col: number, t = .013) {
  b.s.grid(5, 32, (r, c) => {
    const a = c / 32 * Math.PI * 2, u = [0, .55, 1, 1, .55, 0][r], d = (r < 3 ? t : -t) * (r === 2 || r === 3 ? .55 : 1), w = wide(a) * u;
    return [(rx + w) * Math.sin(a), y + d + lift(a) * u * u, (rz + w) * Math.cos(a)];
  }, col, b.cap);
}

export function topHat(b: Body, col: number, band: number, h = .35) {
  const { s, cap } = b, y = b.b.head + .185, [rx, rz] = fit(b, .185, .03);
  s.loft([[y - .02, rx, rz], [y + .05, rx * .96, rz * .96], [y + h * .55, rx * .93, rz * .93], [y + h, rx * 1.04, rz * 1.04], [y + h + .018, rx, rz], [y + h + .02, .001, .001]], col, cap, { seg: 28 });
  s.loft([[y + .012, rx * .985 + .012, rz * .985 + .012], [y + .095, rx * .95 + .014, rz * .95 + .014]], band, cap, { seg: 28, sub: 1 });
  brim(b, y, rx - .01, rz - .01, () => .115, (a) => .075 * Math.sin(a) ** 2 - .02 * Math.cos(a) ** 2, col);
}

export function fedora(b: Body, col: number, band: number) {
  const { s, cap } = b, y = b.b.head + .185, [rx, rz] = fit(b, .185, .03);
  s.grid(9, 30, (r, c) => {
    const a = c / 30 * Math.PI * 2, v = r / 9, q = Math.min(1, v / .72), top = Math.max(0, (v - .72) / .28);
    const pinch = 1 - .2 * q * q * Math.max(0, Math.cos(a)) * Math.abs(Math.sin(a)) * 1.6, k = (1 - .17 * q * q) * (1 - top) * pinch;
    const x = rx * k * Math.sin(a), z = rz * k * Math.cos(a) - .02 * q;
    return [x, y + .29 * q + .03 * Math.sin(top * Math.PI) - .075 * top * top, z];
  }, col, cap);
  s.loft([[y + .008, rx + .008, rz + .008, 0, -.002], [y + .085, rx * .985 + .008, rz * .985 + .008, 0, -.006]], band, cap, { seg: 28, sub: 1 });
  brim(b, y, rx - .01, rz - .01, (a) => .16 + .03 * Math.cos(a) ** 2, (a) => .045 * Math.sin(a) ** 2 - .055 * Math.max(0, Math.cos(a)) + .03 * Math.max(0, -Math.cos(a)), col);
}

// Berretto da divisa con visiera lucida; il fregio lo disegna chi lo indossa.
export function peaked(b: Body, cloth: number, band: number, visor: number, badge: (y: number, z: number) => void) {
  const { s, cap } = b, y = b.b.head + .165, [rx, rz] = fit(b, .165, .032);
  s.loft([[y, rx, rz], [y + .1, rx + .012, rz + .016]], band, cap, { seg: 28, sub: 1 });
  const lift = (z: number) => .075 * (z + .1);
  const crown = new Form([[y + .1, rx + .014, rz + .018], [y + .16, rx + .065, rz + .075], [y + .235, rx + .092, rz + .1], [y + .285, rx + .05, rz + .055], [y + .305, .24, .25], [y + .31, .001, .001]]);
  s.grid(14, 32, (r, c) => { const p = crown.at(r / 14 * 5), a = c / 32 * Math.PI * 2, z = p[2] * Math.cos(a); return [p[1] * Math.sin(a), p[0] + lift(z) * (p[0] - y - .1) * 5, z]; }, cloth, cap);
  s.tube(around(24, (a) => [(rx + .093) * Math.sin(a), y + .235 + lift((rz + .1) * Math.cos(a)) * .7, (rz + .101) * Math.cos(a)]), .009, mix(cloth, 0x000000, .25), cap, { closed: true, rows: 44, seg: 5 });
  s.grid(5, 20, (r, c) => { const a = -1.2 + 2.4 * c / 20, q = [0, .5, 1, 1, .3, 0][r], out = .2 * q * Math.cos(a * .95) ** .7; return [(rx + out * .55) * Math.sin(a), y + .015 + (r < 3 ? 0 : -.018) - out * .36, (rz + out) * Math.cos(a)]; }, visor, cap);
  s.tube(Array.from({ length: 11 }, (_, i) => { const a = -1.35 + 2.7 * i / 10; return [(rx + .016) * Math.sin(a), y + .035, (rz + .016) * Math.cos(a)] as V3; }), .013, GOLD, cap, { seg: 6, rows: 22 });
  for (const k of [-1, 1]) s.ball([k * (rx + .008), y + .035, .09], [.022, .022, .022], GOLD, cap, { seg: 8 });
  badge(y + .165, rz + .085);
}

export function toque(b: Body, col: number) {
  const { s, cap } = b, y = b.b.head + .165, [rx, rz] = fit(b, .165, .032), shade = mix(col, 0x8a94a8, .13);
  s.loft([[y - .01, rx, rz], [y + .1, rx * .99, rz * .99], [y + .2, rx * 1.03, rz * 1.03]], (_r, c) => c % 4 ? col : shade, cap, { seg: 32 });
  s.ball([0, y + .3, 0], [rx * 1.05, .17, rz * 1.02], col, cap, { seg: 16 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + .45; s.ball([Math.sin(a) * rx * .72, y + .3 + .025 * Math.sin(i * 2.4), Math.cos(a) * rz * .7], [.2, .165 + .015 * (i % 2), .2], i % 2 ? col : mix(col, shade, .5), cap, { seg: 11 }); }
  for (const [x, z] of [[-.12, .1], [.13, .04], [-.02, -.13]] as const) s.ball([x, y + .43, z], [.19, .11, .18], col, cap, { seg: 11 });
}

// Lenti tonde o quadrate; con «strap» diventano occhialoni con l'elastico.
export function glasses(b: Body, col: number, o: { r?: number; e?: number; q?: number; lift?: number; wire?: number; lens?: number; strap?: number; bone?: Skin; z?: number } = {}) {
  if (!o.bone && b.look.accessory === 'acc-occhiali-sole') return; // un paio alla volta
  const { s, head } = b, f = b.b.skull, q = o.q ?? 0, r = o.r ?? .088, y = b.b.head + q, bone = o.bone ?? head, gap = o.strap === undefined ? .135 : .125;
  const z0 = o.z ?? f.front(gap, q) + (o.lift ?? .046), wire = o.wire ?? .0105, e = o.e ?? 2, p = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / e);
  for (const k of [-1, 1]) {
    const at = (a: number, g = 1): V3 => { const x = gap + r * g * p(Math.cos(a)); return [k * x, y + r * g * .92 * p(Math.sin(a)), z0 - (x - gap) * .42]; };
    s.tube(around(14, (a) => at(a)), wire, col, bone, { closed: true, rows: 22, seg: 6 });
    if (o.lens) s.ball([k * gap, y, z0 - .012], [r * .97, r * .9, .022], o.lens, bone, { e, turn: [0, k * .4, 0], seg: 14 });
    if (o.strap === undefined) s.tube([at(0), [k * (f.at(4)[1] + .02), y + .01, .08], [k * (f.at(4)[1] + .025), y - .005, -.03]], .009, col, bone, { seg: 5, rows: 5 });
  }
  s.tube([[-gap + r * .96, y + .012, z0 + .03], [0, y + .026, z0 + .045], [gap - r * .96, y + .012, z0 + .03]], wire, col, bone, { seg: 6, rows: 4 });
}

export function moustache(b: Body, col: number, o: { w?: number; r?: number; curl?: number; q?: number; bone?: Skin } = {}) {
  const { s, head } = b, w = o.w ?? .17, r = o.r ?? .036, q = o.q ?? -.142, curl = o.curl ?? .02;
  const p = (x: number, dy: number, lift: number): V3 => [x, b.b.head + q + dy, b.b.skull.front(Math.abs(x), q + dy) + lift];
  for (const k of [-1, 1]) {
    s.tube([p(0, .004, .035), p(k * w * .36, -.004, .05), p(k * w * .72, -.034, .036), p(k * w, -.034 + curl, .024)], (u) => r * Math.sin((.2 + u * .8) * Math.PI) ** .7 + .003, col, o.bone ?? head, { seg: 8, rows: 8 });
  }
}

// Capelli corti: attaccatura davanti, basette, nuca. Sotto un cappello si fermano al bordo.
export function hair(b: Body, col: number, o: { front?: number; side?: number; back?: number; grow?: number; streak?: number; wave?: number; hatted?: number } = {}) {
  const front = o.front ?? .205, side = o.side ?? -.03, back = o.back ?? -.17, wave = o.wave ?? .02, streak = o.streak ?? mix(col, 0xc08a58, .16), g = o.grow ?? .032;
  const hat = b.hat === 'own' || b.hat === 'straw';
  b.shell((a) => { const q = Math.abs(a); return q < 1.05 ? front + wave * Math.cos(a * 5) : q < 1.5 ? side : back; }, hat ? () => o.hatted ?? .28 : null,
    (a, v) => g + (hat ? 0 : .016 * Math.sin(v * Math.PI)) + .005 * Math.cos(a * 11), (_r, c) => c % 4 ? col : streak, b.head, { seg: 34, rows: hat ? 5 : 8 });
}

// Giacca aperta davanti: «gap» è l'angolo dell'apertura a ogni altezza, «hem» l'orlo in ogni direzione.
export function coat(b: Body, f: Form, col: Paint, tone: number, o: {
  top: number; hem: (a: number) => number; gap: (y: number) => number; lining?: number; skin?: Skin; seg?: number; rows?: number;
  lapel?: { lo: number; hi: number; w: number; col: number };
}) {
  const { s } = b, skin = o.skin ?? b.skirt, seg = o.seg ?? 30, rows = o.rows ?? 12, turn = Math.PI * 2;
  const at = (v: number, u: number, g: number): V3 => { const lo = o.hem(turn * u), y = lo + (o.top - lo) * v, q = o.gap(y); return f.point(q + (turn - 2 * q) * u, y, g); };
  s.grid(rows, seg, (r, c) => at(r / rows, c / seg, 0), col, skin);
  s.grid(Math.ceil(rows / 2), Math.ceil(seg / 2), (r, c) => at(r / Math.ceil(rows / 2), c / Math.ceil(seg / 2), -.012), o.lining ?? tone, skin);
  s.tube(Array.from({ length: 15 }, (_, i) => at(0, i / 14, -.002)), .0075, tone, skin, { seg: 5, rows: 30 });
  for (const u of [0, 1]) {
    s.tube(Array.from({ length: 8 }, (_, i) => at(i / 7, u, .001)), .0075, tone, skin, { seg: 5, rows: 14 });
    if (!o.lapel) continue;
    const { lo, hi, w, col: lc } = o.lapel, k = u ? -1 : 1;
    const wing = (v: number) => w * (v < .72 ? .12 + 1.22 * v : v < .8 ? .72 : .92 - .5 * (v - .8));
    const p = (v: number, c: number): V3 => { const y = lo + (hi - lo) * v; return f.point(k * (o.gap(y) - .03 + wing(v) * c), y, .017 + .007 * Math.sin(c * Math.PI)); };
    s.grid(9, 3, (r, c) => p(r / 9, c / 3), lc, b.torso);
    s.tube(Array.from({ length: 10 }, (_, i) => p(i / 9, 1)), .0055, mix(lc, 0x000000, .3), b.torso, { seg: 5, rows: 12 });
  }
}

// Triangolo di camicia fra i risvolti, con colletto.
export function shirt(b: Body, f: Form, col: number, lo: number, hi: number, w: number) {
  const { s, chest } = b;
  s.grid(6, 6, (r, c) => { const v = r / 6, x = w * (.1 + .9 * v) * (c / 3 - 1), y = lo + (hi - lo) * v; return [x, y, f.front(x, y) + .008]; }, col, chest);
  collar(b, col, hi);
}
export function collar(b: Body, col: number, y: number, z = .1) {
  for (const k of [-1, 1]) b.s.grid(3, 4, (r, c) => { const u = c / 4, v = r / 3; return [k * (.012 + .115 * u), y + .028 - .08 * v * (1 - .35 * u) + (1 - v) * .012, z + .075 * v * (1 - .3 * u) - .075 * u * u]; }, col, b.chest);
}
export function tie(b: Body, f: Form, col: Paint, y: number, lo: number, w = .036) {
  const { s, chest, torso } = b;
  s.ball([0, y, f.front(0, y) + .03], [.03, .03, .022], typeof col === 'number' ? col : col(0, 0, 0, 0, 0), chest, { e: 2.6, seg: 9 });
  s.grid(9, 4, (r, c) => { const v = r / 9, q = v < .12 ? v / .12 : 1 - .5 * (v - .12) / .88, x = w * q * (c / 2 - 1), yy = lo + (y - lo) * v; return [x, yy, f.front(x, yy) + .026 - .012 * Math.abs(c / 2 - 1)]; }, col, torso);
}
export function bow(b: Body, f: Form, col: number, y: number, r = 1) {
  const { s, chest } = b, z = f.front(0, y) + .035;
  for (const k of [-1, 1]) s.tube([[k * .008, y, z], [k * .045 * r, y, z], [k * .088 * r, y + .002, z - .018]], (u) => (.012 + .032 * u) * r, col, chest, { seg: 9, rows: 4, flat: .55 });
  s.ball([0, y, z + .006], [.019 * r, .023 * r, .018], mix(col, 0xffffff, .14), chest, { seg: 9 });
}
export function buttons(b: Body, f: Form, x: number, ys: readonly number[], col = GOLD, r = .02, lift = .006) {
  for (const y of ys) b.s.ball([x, y, f.front(x, y) + lift], [r, r, r * .55], col, b.torso, { seg: 8 });
}
export function pocket(b: Body, f: Form, x: number, y: number, w: number, h: number, col: number, edge: number, lift = .01) {
  b.s.patch([[x - w, y - h], [x + w, y - h], [x + w, y], [x - w, y]], f, lift, col, b.skirt);
  b.s.seam([[x - w, y], [x, y - .004], [x + w, y]], f, .006, edge, b.skirt, lift + .003);
}

// Fascia di traverso, dalla spalla di sinistra (di chi guarda) al fianco opposto e dietro la schiena.
export function sash(b: Body, f: Form, cols: readonly number[], from: readonly [number, number], to: readonly [number, number], w: number, lift = .02) {
  const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy), n = cols.length;
  for (const back of [false, true]) b.s.grid(16, n, (r, c) => {
    const u = r / 16, d = (c / n - .5) * w, y = from[1] + dy * u + d * dx / len, half = f.level(y)[1];
    const x = Math.max(-half, Math.min(half, from[0] + dx * u - d * dy / len));
    return [x, y, f.front(x, y, back) + (back ? -lift : lift)];
  }, (_r, c) => cols[c], b.torso);
}

export function belt(b: Body, f: Form, col: number, y: number, h: number, buckle = GOLD, grow = .014) {
  const { s, torso } = b;
  s.loft(new Form([[y - h / 2, ...ringAt(f, y - h / 2, grow)], [y + h / 2, ...ringAt(f, y + h / 2, grow)]], f.e), col, torso, { seg: 28, sub: 1 });
  s.box([0, y, f.front(0, y) + grow + .008], [h * 1.35, h * 1.25, .022], buckle, torso, undefined, 6);
  s.box([0, y, f.front(0, y) + grow + .017], [h * .8, h * .7, .016], col, torso, undefined, 6);
}
const ringAt = (f: Form, y: number, g: number): [number, number, number, number] => { const [, rx, rz, x, z] = f.level(y); return [rx + g, rz + g, x, z]; };

// Gambale di stivale, da infilare sopra il pantalone.
export function bootLeg(b: Body, i: 0 | 1, col: number, h: number, r = .12, laces = 0) {
  const x = (i ? 1 : -1) * b.b.legs, { s } = b, dark = mix(col, INK, .3);
  s.loft([[.07, r * .86, r * .98, x], [h * .5, r * .9, r * .98, x], [h, r, r * 1.06, x]], col, b.trouser(i), { seg: 14, caps: true });
  s.loft([[h - .025, r + .007, r * 1.06 + .007, x], [h + .012, r + .007, r * 1.06 + .007, x]], dark, b.trouser(i), { seg: 14, sub: 1 });
  for (let q = 0; q < laces; q++) for (const k of [-1, 1]) s.rod([x - k * .034, .125 + q * .045, r * 1.0], [x + k * .034, .155 + q * .045, r * 1.005], .006, .006, 0xd8bd8a, b.trouser(i), 5);
}

// Fettuccia che scende da una spalla e passa dietro la schiena.
export function strap(b: Body, f: Form, col: number, from: readonly [number, number], to: readonly [number, number], r = .02) {
  const p = (u: number, back: boolean): V3 => { const x = from[0] + (to[0] - from[0]) * u, y = from[1] + (to[1] - from[1]) * u, w = f.level(y)[1] * .99; return [x, y, f.front(Math.max(-w, Math.min(w, x)), y, back) + (back ? -.012 : .014)]; };
  b.s.tube([...[1, .75, .5, .25, 0].map((u) => p(u, false)), [from[0] * 1.02, from[1] + .035, 0], ...[0, .25, .5, .75, 1].map((u) => p(u, true))], r, col, b.torso, { seg: 6, rows: 28, flat: .45 });
}
