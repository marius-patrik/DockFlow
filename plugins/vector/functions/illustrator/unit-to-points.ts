import { type DocumentUnit, POINTS_PER_UNIT } from './lifecycle';

export function unitToPoints(value: number, unit: DocumentUnit): number {
  return value * POINTS_PER_UNIT[unit];
}
