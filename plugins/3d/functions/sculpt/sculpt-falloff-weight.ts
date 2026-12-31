import { clamp, type SculptBrush } from './sculpt-types';

/** Falloff weight at normalised distance t (0 centre, 1 rim). */
export function sculptFalloffWeight(brush: SculptBrush, t: number): number {
  const x = clamp(t, 0, 1);
  switch (brush.falloff) {
    case 'constant':
      return x < 1 ? 1 : 0;
    case 'linear':
      return 1 - x;
    case 'root':
      return Math.sqrt(Math.max(0, 1 - x * x));
    case 'sharp':
      return (1 - x) ** 3;
    case 'custom': {
      const curve = brush.falloffCurve;
      if (!curve || curve.length === 0) return 1 - x;
      if (curve.length === 1) return curve[0] as number;
      const pos = x * (curve.length - 1);
      const i = Math.min(curve.length - 2, Math.floor(pos));
      const f = pos - i;
      return (curve[i] as number) * (1 - f) + (curve[i + 1] as number) * f;
    }
    default: {
      // Smooth (Blender default): cosine-shaped, flat at centre/rim.
      const s = 1 - x * x;
      return s * s * (3 - 2 * s);
    }
  }
}
