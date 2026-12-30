import type { MeasurementUnit } from './customisation';
import { MM_PER_UNIT } from './schematic-canvas';
import { finite } from './schematic-canvas-finite';

export function gridStepMm(spacing: number, unit: MeasurementUnit): number {
  const mm = finite(spacing) * MM_PER_UNIT[unit];
  return Math.min(25.4, Math.max(0.01, mm > 0 ? mm : 1.27));
}
