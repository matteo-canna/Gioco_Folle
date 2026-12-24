import * as T from 'three';
import type { V3 } from './sculpt';

const d = new T.Vector3(), p = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(), one = new T.Vector3();
const basis = new T.Matrix4();

// Piega un arto a due ossa perché la mano (o il piede) arrivi al bersaglio. A riposo l'arto scende
// lungo -y; il gomito (o il ginocchio) sporge verso `pole`. Tutto è nello spazio dell'osso padre.
export function reach(upper: T.Bone, lower: T.Bone, a: number, b: number, target: V3, pole: V3, knee = false) {
  d.set(...target as [number, number, number]).sub(upper.position);
  const far = Math.min((a + b) * .999, Math.max(Math.abs(a - b) + .02, d.length()));
  d.normalize();
  p.set(...pole as [number, number, number]);
  p.addScaledVector(d, -p.dot(d));
  if (p.lengthSq() < 1e-6) p.set(0, 0, 1).addScaledVector(d, -d.z);
  p.normalize();
  const cos = (a * a + far * far - b * b) / (2 * a * far), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  one.copy(d).multiplyScalar(cos).addScaledVector(p, sin);
  x.crossVectors(d, p).normalize();
  // Il ginocchio si piega all'indietro, il gomito in avanti.
  if (knee) x.negate();
  y.copy(one).negate();
  z.crossVectors(x, y);
  upper.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  lower.rotation.set((knee ? 1 : -1) * (Math.PI - Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - far * far) / (2 * a * b))))), 0, 0);
}
