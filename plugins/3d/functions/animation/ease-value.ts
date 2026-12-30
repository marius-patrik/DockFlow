import type { BlenderEasing } from '../scene-types';
import { clamp } from './clamp';

/** Easing equations (Blender/Penner), t in [0,1]. */
export function easeValue(easing: BlenderEasing, mode: string, t: number): number {
  const x = clamp(t, 0, 1);
  const apply = (fn: (v: number) => number) =>
    mode === 'out'
      ? 1 - fn(1 - x)
      : mode === 'inOut'
        ? x < 0.5
          ? fn(x * 2) / 2
          : 1 - fn((1 - x) * 2) / 2
        : fn(x);
  switch (easing) {
    case 'sine':
      return apply((v) => 1 - Math.cos((v * Math.PI) / 2));
    case 'quad':
      return apply((v) => v * v);
    case 'cubic':
      return apply((v) => v ** 3);
    case 'quart':
      return apply((v) => v ** 4);
    case 'quint':
      return apply((v) => v ** 5);
    case 'expo':
      return apply((v) => (v === 0 ? 0 : 2 ** (10 * (v - 1))));
    case 'circ':
      return apply((v) => 1 - Math.sqrt(1 - v * v));
    case 'back':
      return apply((v) => v * v * (2.70158 * v - 1.70158));
    case 'bounce': {
      const bounceOut = (v: number) => {
        if (v < 1 / 2.75) return 7.5625 * v * v;
        if (v < 2 / 2.75) return 7.5625 * (v - 1.5 / 2.75) ** 2 + 0.75;
        if (v < 2.5 / 2.75) return 7.5625 * (v - 2.25 / 2.75) ** 2 + 0.9375;
        return 7.5625 * (v - 2.625 / 2.75) ** 2 + 0.984375;
      };
      return mode === 'in'
        ? 1 - bounceOut(1 - x)
        : mode === 'inOut'
          ? x < 0.5
            ? (1 - bounceOut(1 - 2 * x)) / 2
            : (1 + bounceOut(2 * x - 1)) / 2
          : bounceOut(x);
    }
    case 'elastic':
      return apply((v) =>
        v === 0 || v === 1
          ? v
          : -(2 ** (10 * (v - 1))) * Math.sin(((v - 1) * 10 - 0.75) * ((2 * Math.PI) / 3)),
      );
    default:
      return x;
  }
}
