import type { DimensionSpec } from './model';
import { UNIT_TO_PT } from './perspective';

export function formatMeasure(
  pt: number,
  units: DimensionSpec['units'],
  precision: number,
): string {
  return `${(pt / UNIT_TO_PT[units]).toFixed(Math.max(0, Math.min(6, precision)))} ${units}`;
}
