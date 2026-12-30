import type { Vec } from './model';
import { multiplyMatrix } from './multiply-matrix';
import type { Matrix } from './path-ops';
import { translateMatrix } from './translate-matrix';

/** Reflect across a line through the pivot at `angle` degrees. */
export function reflectAngleMatrix(angle: number, pivot: Vec): Matrix {
  const r = (angle * Math.PI) / 180;
  const cos2 = Math.cos(2 * r);
  const sin2 = Math.sin(2 * r);
  const m: Matrix = { a: cos2, b: sin2, c: sin2, d: -cos2, e: 0, f: 0 };
  return multiplyMatrix(
    translateMatrix(pivot.x, pivot.y),
    multiplyMatrix(m, translateMatrix(-pivot.x, -pivot.y)),
  );
}
