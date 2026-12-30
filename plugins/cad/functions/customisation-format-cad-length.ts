import type { CadPreferences } from '../cad-types';

/** Length in the preference unit at preference precision (stock mm/2). */
export function formatCadLength(prefs: CadPreferences, mm: number): string {
  const factors: Record<string, number> = { mm: 1, cm: 0.1, m: 0.001, in: 1 / 25.4, ft: 1 / 304.8 };
  const unit = prefs.units in factors ? prefs.units : 'mm';
  const precision = Math.min(6, Math.max(0, Math.round(prefs.precision || 0)));
  return `${(mm * (factors[unit] ?? 0)).toFixed(precision)} ${unit}`;
}
