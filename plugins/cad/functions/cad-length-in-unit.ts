import type { CadDisplayUnit } from '../cad-types';
import { MM_PER_UNIT } from './documents';

export function cadLengthInUnit(mm: number, unit: CadDisplayUnit): number {
  return mm / MM_PER_UNIT[unit];
}
