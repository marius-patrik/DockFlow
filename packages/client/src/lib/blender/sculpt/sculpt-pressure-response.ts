import { clamp, type SculptBrush } from './sculpt-types';

/** Map raw pen pressure through the brush pressure curve. */
export function sculptPressureResponse(brush: SculptBrush, pressure: number): number {
  const curve = brush.pressureCurve;
  const x = clamp(pressure, 0, 1);
  if (!curve || curve.length === 0) return x;
  if (curve.length === 1) return curve[0] as number;
  const pos = x * (curve.length - 1);
  const i = Math.min(curve.length - 2, Math.floor(pos));
  const f = pos - i;
  return (curve[i] as number) * (1 - f) + (curve[i + 1] as number) * f;
}
