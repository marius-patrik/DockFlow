import type { CadDisplayUnit } from '../cad-types';
import { MM_PER_UNIT } from './documents';

export function cadLengthToMm(value: number, unit: CadDisplayUnit): number {
  return value * MM_PER_UNIT[unit];
}
