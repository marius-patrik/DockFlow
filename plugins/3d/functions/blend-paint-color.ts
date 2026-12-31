import { clamp01 } from './images-clamp01';
import type { BlenderPaintBlendMode, Vec3 } from './scene-types';

export function blendPaintColor(
  base: Vec3,
  layer: Vec3,
  mode: BlenderPaintBlendMode,
  factor: number,
): Vec3 {
  const f = clamp01(factor);
  const per = (b: number, l: number): number => {
    switch (mode) {
      case 'multiply':
        return b * l;
      case 'add':
        return b + l;
      case 'subtract':
        return b - l;
      case 'screen':
        return 1 - (1 - b) * (1 - l);
      case 'overlay':
        return b < 0.5 ? 2 * b * l : 1 - 2 * (1 - b) * (1 - l);
      case 'darken':
        return Math.min(b, l);
      case 'lighten':
        return Math.max(b, l);
      default:
        return l;
    }
  };
  return [
    clamp01(base[0] + (per(base[0], layer[0]) - base[0]) * f),
    clamp01(base[1] + (per(base[1], layer[1]) - base[1]) * f),
    clamp01(base[2] + (per(base[2], layer[2]) - base[2]) * f),
  ];
}
