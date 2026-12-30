import { convertUnit } from './preferences';
import type { VectorPreferences } from './workspace';

/** Which Units preference governs a measurement readout. */
export type VectorUnitKind = 'general' | 'stroke' | 'type' | 'eastAsian';

const DECIMALS: Record<string, number> = {
  pt: 1,
  px: 1,
  mm: 2,
  cm: 3,
  in: 3,
  q: 1,
  h: 1,
};

/**
 * Format a point value in the unit the Units preferences select for
 * its kind (parity §23): general measurements, stroke weights, type
 * sizes and East Asian type sizes each follow their own preference.
 * Stock preferences render points, matching the previous readouts.
 */
export function formatVectorMeasurement(
  prefs: VectorPreferences,
  valuePt: number,
  kind: VectorUnitKind = 'general',
): string {
  if (!Number.isFinite(valuePt)) return '—';
  const unit = prefs.units[kind];
  const value = convertUnit(valuePt, 'pt', unit);
  const decimals = DECIMALS[unit] ?? 2;
  const rounded = Number(value.toFixed(decimals));
  return `${rounded} ${unit}`;
}

export type VectorRulerUnit = 'pt' | 'mm' | 'cm' | 'in' | 'px';

const RULER_UNITS: readonly string[] = ['pt', 'mm', 'cm', 'in', 'px'];

/**
 * Ruler unit: a non-stock general-unit preference wins over the
 * document's ruler unit, so changing Preferences → Units moves the
 * rulers; at the stock 'pt' the document setting stands.
 */
export function vectorRulerUnit(
  prefs: VectorPreferences,
  docUnit: VectorRulerUnit,
): VectorRulerUnit {
  const general = prefs.units.general;
  return general !== 'pt' && RULER_UNITS.includes(general) ? (general as VectorRulerUnit) : docUnit;
}
