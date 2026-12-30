import type { CadAccessibilityState } from '../cad-types';
import type { CadLocale } from './accessibility';
import { colourMapAt } from './colour-map-at';
import { formatCadNumber } from './format-cad-number';

/** Legend stops with localised value labels (never colour-only). */
export function colourMapLegend(
  map: CadAccessibilityState['prefs']['colourMap'],
  min: number,
  max: number,
  unit: string,
  locale: CadLocale,
  count = 5,
): Array<{ fraction: number; colour: string; label: string }> {
  const steps = Math.min(11, Math.max(2, Math.floor(count) || 5));
  return Array.from({ length: steps }, (_, index) => {
    const fraction = index / (steps - 1);
    return {
      fraction,
      colour: colourMapAt(map, fraction),
      label: formatCadNumber(min + (max - min) * fraction, locale, { unit }),
    };
  });
}
