import { clamp } from './clamp';
import type { GreasePencilBrushSettings } from './grease-pencil-catalogue';

/** Pressure response for a brush curve. */
export function pressureFactor(
  curve: GreasePencilBrushSettings['pressureCurve'],
  pressure: number,
): number {
  const value = clamp(pressure, 0, 1);
  if (curve === 'soft') return Math.sqrt(value);
  if (curve === 'hard') return value * value;
  return value;
}
