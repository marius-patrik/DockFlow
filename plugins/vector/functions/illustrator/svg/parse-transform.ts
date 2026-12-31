import { multiply } from './multiply';
import { IDENTITY, type Matrix } from './svg-types';

export function parseTransform(value: string | undefined): Matrix {
  if (!value) return IDENTITY;
  let result = IDENTITY;
  for (const m of value.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const args = (m[2] ?? '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    let t: Matrix = IDENTITY;
    if (m[1] === 'translate') t = [1, 0, 0, 1, args[0] ?? 0, args[1] ?? 0];
    else if (m[1] === 'scale') t = [args[0] ?? 1, 0, 0, args[1] ?? args[0] ?? 1, 0, 0];
    else if (m[1] === 'rotate') {
      const r = ((args[0] ?? 0) * Math.PI) / 180;
      const rot: Matrix = [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
      t =
        args.length >= 3
          ? multiply(multiply([1, 0, 0, 1, args[1] ?? 0, args[2] ?? 0], rot), [
              1,
              0,
              0,
              1,
              -(args[1] ?? 0),
              -(args[2] ?? 0),
            ])
          : rot;
    } else if (m[1] === 'matrix' && args.length === 6) t = args as Matrix;
    result = multiply(result, t);
  }
  return result;
}
