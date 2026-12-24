import * as T from 'three';

// Attrezzi per modellare i personaggi. Si lavora nello spazio della posa di riposo: y=0 è il
// pavimento, +z è davanti. Ogni superficie finisce nella stessa geometria e segue fino a
// quattro ossa, così gomiti, ginocchia e orli si piegano senza spezzarsi.

export type V3 = readonly [number, number, number];
export type Weights = [T.Bone, number][];
export type Skin = T.Bone | ((x: number, y: number, z: number) => Weights);
// Un colore, oppure una trama decisa riga per riga e colonna per colonna (righe, quadri).
export type Paint = number | ((row: number, col: number, x: number, y: number, z: number) => number);
// Anello: altezza, larghezza, profondità, spostamento x e z.
export type Ring = readonly [number, number, number, number?, number?];

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Colori lucidi: metalli, vetro, cuoio verniciato. Gli altri restano opachi come stoffa e pelle.
const shiny = new Set<number>();
export function gloss(col: number) { shiny.add(col); return col; }

const power = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** (2 / e);
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// Profilo ad anelli, dal basso verso l'alto.
export class Form {
  constructor(readonly rings: Ring[], readonly e = 2.2) {}
  // u scorre lungo gli anelli
  at(u: number): [number, number, number, number, number] {
    const n = this.rings.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(u))), t = u - i;
    const get = (k: number, c: number) => this.rings[Math.min(n, Math.max(0, k))][c] ?? 0;
    return [0, 1, 2, 3, 4].map((c) => {
      const v = spline(get(i - 1, c), get(i, c), get(i + 1, c), get(i + 2, c), t);
      return c === 1 || c === 2 ? Math.max(.001, v) : v;
    }) as [number, number, number, number, number];
  }
  level(y: number) {
    let lo = 0, hi = this.rings.length - 1;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      if (this.at(m)[0] < y) lo = m; else hi = m;
    }
    return this.at((lo + hi) / 2);
  }
  point(angle: number, y: number, grow = 0): V3 {
    const [, rx, rz, cx, cz] = this.level(y);
    return [cx + (rx + grow) * power(Math.sin(angle), this.e), y, cz + (rz + grow) * power(Math.cos(angle), this.e)];
  }
  // Profondità della superficie davanti (o dietro) nel punto x,y.
  front(x: number, y: number, back = false) {
    const [, rx, rz, cx, cz] = this.level(y);
    const k = Math.min(1, Math.abs((x - cx) / rx));
    return cz + (back ? -1 : 1) * rz * (1 - k ** this.e) ** (1 / this.e);
  }
}

export interface Surface { seg?: number; sub?: number; from?: number; to?: number; caps?: boolean; grow?: number; tint?: Tint }
// Sfumatura morbida, calcolata vertice per vertice (guance, naso, barba di un giorno).
export type Tint = (x: number, y: number, z: number, base: number) => number

export class Sculptor {
  readonly bones: T.Bone[] = [];
  // 1 per l'anteprima da vicino; meno sul tabellone, dove il personaggio è piccolo.
  constructor(private detail = 1) {}
  private fine(n: number, paint: Paint, least: number) {
    return typeof paint === 'number' ? Math.max(least, Math.round(n * this.detail)) : n;
  }
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private shine: number[] = [];
  private index: number[] = [];
  private bone: number[] = [];
  private weight: number[] = [];
  // Trasporta ciò che si disegna in mano dalla posa di scena alla posa di riposo.
  private frame: T.Matrix4 | null = null;

  joint(name: string, parent: T.Bone | null, x: number, y: number, z = 0) {
    const b = new T.Bone();
    b.name = name;
    if (parent) {
      const p = parent.getWorldPosition(new T.Vector3());
      b.position.set(x - p.x, y - p.y, z - p.z);
      parent.add(b);
    } else b.position.set(x, y, z);
    b.updateWorldMatrix(true, false);
    this.bones.push(b);
    return b;
  }

  within(frame: T.Matrix4, draw: () => void) {
    this.frame = frame;
    draw();
    this.frame = null;
  }

  // Griglia rows × cols di punti, eventualmente chiusa in giro.
  grid(rows: number, cols: number, at: (r: number, c: number) => V3, paint: Paint, skin: Skin, tint?: Tint) {
    const points: V3[] = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) points.push(at(r, c));
    const index: number[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + cols + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
    this.surface(points, index, paint, skin, cols, tint);
  }

  private surface(points: V3[], index: number[], paint: Paint, skin: Skin, cols = 1, tint?: Tint) {
    const v = points.map((p) => new T.Vector3(...p));
    if (this.frame) for (const p of v) p.applyMatrix4(this.frame);
    // Normali fuse sui bordi coincidenti: nessuna cucitura.
    const sums = new Map<string, T.Vector3>();
    const key = v.map((p) => `${Math.round(p.x * 5e3)},${Math.round(p.y * 5e3)},${Math.round(p.z * 5e3)}`);
    const ab = new T.Vector3(), ac = new T.Vector3();
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      ab.subVectors(v[b], v[a]).cross(ac.subVectors(v[c], v[a]));
      for (const k of new Set([key[a], key[b], key[c]])) {
        const s = sums.get(k);
        if (s) s.add(ab); else sums.set(k, ab.clone());
      }
    }
    for (const n of sums.values()) if (n.lengthSq() > 1e-18) n.normalize(); else n.set(0, 1, 0);
    const c = new T.Color();
    const push = (i: number, col: number) => {
      const p = v[i], n = sums.get(key[i]) ?? new T.Vector3(0, 1, 0);
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      c.set(tint ? tint(p.x, p.y, p.z, col) : col);
      // Ombra dipinta: ciò che guarda in basso è un po' più scuro e freddo.
      const low = .5 - .5 * n.y;
      c.multiplyScalar(1.04 - .27 * low * low); c.b *= 1 + .05 * low;
      this.shine.push(shiny.has(col) ? 1 : 0);
      this.color.push(c.r, c.g, c.b);
      const w = typeof skin === 'function' ? skin(p.x, p.y, p.z) : [[skin, 1]] as Weights;
      const total = w.reduce((s, [, q]) => s + q, 0) || 1;
      for (let k = 0; k < 4; k++) {
        this.bone.push(w[k] ? this.bones.indexOf(w[k][0]) : 0);
        this.weight.push(w[k] ? w[k][1] / total : 0);
      }
    };
    let offset = this.position.length / 3;
    if (typeof paint === 'number') {
      for (let i = 0; i < v.length; i++) push(i, paint);
      for (const i of index) this.index.push(i + offset);
    } else for (let i = 0; i < index.length; i += 6) {
      // Ogni riquadro ha i suoi vertici: i confini tra i colori restano netti.
      const q = [index[i], index[i + 1], index[i + 2], index[i + 5]];
      const m = v[q[0]].clone().add(v[q[2]]).multiplyScalar(.5);
      const cell = i / 6, col = paint(Math.floor(cell / cols), cell % cols, m.x, m.y, m.z);
      for (const k of q) push(k, col);
      this.index.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
      offset += 4;
    }
  }

  loft(form: Form | Ring[], paint: Paint, skin: Skin, o: Surface = {}) {
    const f = form instanceof Form ? form : new Form(form);
    const seg = this.fine(o.seg ?? 16, paint, 9), rows = (f.rings.length - 1) * this.fine(o.sub ?? 2, paint, 1);
    const from = o.from ?? 0, to = o.to ?? Math.PI * 2, g = o.grow ?? 0;
    const at = (r: number, c: number): V3 => {
      const [y, rx, rz, cx, cz] = f.at(r / rows * (f.rings.length - 1));
      const a = from + (to - from) * c / seg;
      return [cx + (rx + g) * power(Math.sin(a), f.e), y, cz + (rz + g) * power(Math.cos(a), f.e)];
    };
    this.grid(rows, seg, at, paint, skin, o.tint);
    if (o.caps) for (const r of [0, rows]) {
      const [y, , , cx, cz] = f.at(r ? f.rings.length - 1 : 0);
      this.grid(1, seg, (k, c) => k === (r ? 1 : 0) ? [cx, y, cz] : at(r, c), typeof paint === 'number' ? paint : paint(r ? rows - 1 : 0, 0, cx, y, cz), skin);
    }
  }

  // Ellissoide; con e>2 diventa un blocco dagli spigoli morbidi.
  ball(at: V3, size: V3, paint: Paint, skin: Skin, o: { e?: number; turn?: V3; seg?: number; floor?: number } = {}) {
    const seg = this.fine(o.seg ?? 12, paint, 6), rows = Math.max(4, Math.round(seg * .62)), e = o.e ?? 2;
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...(o.turn ?? [0, 0, 0]) as [number, number, number]));
    const p = new T.Vector3();
    this.grid(rows, seg, (r, c) => {
      const b = -Math.PI / 2 + Math.PI * r / rows, a = Math.PI * 2 * c / seg;
      const k = power(Math.cos(b), e);
      p.set(size[0] * k * power(Math.sin(a), e), size[1] * power(Math.sin(b), e), size[2] * k * power(Math.cos(a), e)).applyMatrix4(m);
      return [p.x + at[0], Math.max(o.floor ?? -9, p.y + at[1]), p.z + at[2]];
    }, paint, skin);
  }

  box(at: V3, size: V3, paint: Paint, skin: Skin, turn?: V3, e = 9) {
    this.ball(at, [size[0] / 2, size[1] / 2, size[2] / 2], paint, skin, { e, turn, seg: 12 });
  }

  // Tubo lungo una curva; il raggio può cambiare lungo il percorso.
  tube(points: V3[], radius: number | ((u: number) => number), paint: Paint, skin: Skin, o: { seg?: number; rows?: number; flat?: number; closed?: boolean } = {}) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), o.closed);
    const seg = this.fine(o.seg ?? 7, paint, 5), rows = this.fine(o.rows ?? Math.max(2, (points.length - 1) * 4), paint, Math.min(o.rows ?? 2, points.length - 1));
    const { normals, binormals } = curve.computeFrenetFrames(rows, o.closed);
    const r = typeof radius === 'number' ? () => radius : radius;
    this.grid(rows + 2, seg, (k, c) => {
      const i = Math.min(rows, Math.max(0, k - 1)), p = curve.getPoint(i / rows), a = -Math.PI * 2 * c / seg;
      const q = !o.closed && (k === 0 || k === rows + 2) ? 0 : r(i / rows);
      p.addScaledVector(normals[i], Math.cos(a) * q).addScaledVector(binormals[i], Math.sin(a) * q * (o.flat ?? 1));
      return [p.x, p.y, p.z];
    }, paint, skin);
  }

  rod(a: V3, b: V3, r0: number, r1: number, paint: Paint, skin: Skin, seg = 10, rows = 1) {
    this.tube([a, b], (u) => r0 + (r1 - r0) * u, paint, skin, { seg, rows });
  }

  // Toppa a quattro angoli appoggiata su un profilo: tasche, risvolti, cartellini.
  patch(corners: readonly [number, number][], form: Form, lift: number, paint: Paint, skin: Skin, o: { n?: number; back?: boolean } = {}) {
    const n = o.n ?? 3, [a, b, c, d] = corners, side = o.back ? -1 : 1;
    this.grid(n + 2, n + 2, (r, q) => {
      const v = Math.min(1, Math.max(0, (r - 1) / n)), u = Math.min(1, Math.max(0, (q - 1) / n));
      const x = (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v;
      const y = (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v;
      const rim = r === 0 || q === 0 || r === n + 2 || q === n + 2;
      return [x, y, form.front(x, y, o.back) + side * (rim ? -.012 : lift)];
    }, paint, skin);
  }

  // Linea cucita sopra un profilo.
  seam(points: readonly [number, number][], form: Form, radius: number, paint: number, skin: Skin, lift = 0) {
    this.tube(points.map(([x, y]) => [x, y, form.front(x, y) + lift] as V3), radius, paint, skin, { seg: 5 });
  }

  build() {
    const g = new T.BufferGeometry();
    g.setIndex(this.index);
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3));
    g.setAttribute('gloss', new T.Float32BufferAttribute(this.shine, 1));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.weight, 4));
    return g;
  }
}
