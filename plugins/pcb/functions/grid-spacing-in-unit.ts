import type { MeasurementUnit } from './customisation';
import { MM_PER_UNIT } from './schematic-canvas';
import { finite } from './schematic-canvas-finite';

export function gridSpacingInUnit(spacingMm: number, unit: MeasurementUnit): number {
  return finite(spacingMm, 1.27) / MM_PER_UNIT[unit];
}
