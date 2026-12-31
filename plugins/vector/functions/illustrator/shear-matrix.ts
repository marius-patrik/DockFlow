import type { Vec } from './model';
import type { Matrix } from './path-ops';
import { around } from './path-ops-around';

/** Shear by angle (degrees) along an axis through the pivot. */
export const shearMatrix = (
  degrees: number,
  axis: 'horizontal' | 'vertical',
  pivot: Vec,
): Matrix => {
  const t = Math.tan((degrees * Math.PI) / 180);
  return around(
    pivot,
    axis === 'horizontal'
      ? { a: 1, b: 0, c: t, d: 1, e: 0, f: 0 }
      : { a: 1, b: t, c: 0, d: 1, e: 0, f: 0 },
  );
};
