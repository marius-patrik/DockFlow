import type { CadDrawingDimension } from '../cad-types';
import { fitDeviations } from './fit-deviations';

export function toleranceText(dimension: CadDrawingDimension, valueMm: number): string {
  const tolerance = dimension.tolerance;
  if (!tolerance || tolerance.mode === 'none') return '';
  if (tolerance.mode === 'symmetric') return ` ±${(tolerance.plusMm ?? 0).toFixed(2)}`;
  if (tolerance.mode === 'deviation')
    return ` +${(tolerance.plusMm ?? 0).toFixed(2)}/−${(tolerance.minusMm ?? 0).toFixed(2)}`;
  if (tolerance.mode === 'limits')
    return ` [${(tolerance.lowerMm ?? valueMm).toFixed(2)}–${(tolerance.upperMm ?? valueMm).toFixed(2)}]`;
  if (tolerance.mode === 'fit' && tolerance.fitClass) {
    const deviations = fitDeviations(valueMm, tolerance.fitClass);
    if (!deviations) return ` ${tolerance.fitClass}`;
    return ` ${tolerance.fitClass} (${(deviations.hole[0] / 1000).toFixed(3)}/${(deviations.hole[1] / 1000).toFixed(3)})`;
  }
  return '';
}
