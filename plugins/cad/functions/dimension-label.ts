import type { CadLocale } from './accessibility';
import { formatCadNumber } from './format-cad-number';

/** Dimension field label with unit, for assistive tech. */
export function dimensionLabel(
  name: string,
  value: number,
  unit: string,
  locale: CadLocale,
  precision = 2,
): string {
  return `${name}: ${formatCadNumber(value, locale, { precision, unit })}`;
}
