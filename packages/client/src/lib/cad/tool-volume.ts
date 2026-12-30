import type { CadToolShape } from '../cad-types';
import type { Vec3 } from './modify';
import { finite } from './modify-finite';

/** Analytic primitive volume (same size semantics as the kernel). */
export function toolVolume(shape: CadToolShape, size: Vec3): number {
  const [a, b, c] = size.map((v) => Math.max(0, finite(v, 0))) as Vec3;
  switch (shape) {
    case 'box':
      return a * b * c;
    case 'cylinder':
      return Math.PI * a * a * b;
    case 'sphere':
      return (4 / 3) * Math.PI * a ** 3;
    case 'cone':
      return (Math.PI * c * (a * a + a * b + b * b)) / 3;
    case 'torus':
      return 2 * Math.PI * Math.PI * a * b * b;
  }
}
