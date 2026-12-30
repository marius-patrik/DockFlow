import type { CadDocumentMeta } from '../cad-types';
import { cadLengthInUnit } from './cad-length-in-unit';

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Format an internal mm length in the document display unit. */
export function formatCadLength(
  mm: number,
  settings: Pick<CadDocumentMeta['settings'], 'displayUnit' | 'fractionalInches' | 'precision'>,
): string {
  const unit = settings.displayUnit;
  if (unit === 'in' && settings.fractionalInches) {
    const total64 = Math.round((mm / 25.4) * 64);
    const sign = total64 < 0 ? '-' : '';
    const abs = Math.abs(total64);
    const whole = Math.floor(abs / 64);
    const remainder = abs % 64;
    if (remainder === 0) return `${sign}${whole} in`;
    const divisor = gcd(remainder, 64);
    const fraction = `${remainder / divisor}/${64 / divisor}`;
    return whole > 0 ? `${sign}${whole} ${fraction} in` : `${sign}${fraction} in`;
  }
  const value = cadLengthInUnit(mm, unit);
  return `${value.toFixed(settings.precision)} ${unit}`;
}
