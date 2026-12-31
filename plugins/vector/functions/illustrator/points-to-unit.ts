import { type DocumentUnit, POINTS_PER_UNIT } from './lifecycle';

export function pointsToUnit(points: number, unit: DocumentUnit): number {
  return points / POINTS_PER_UNIT[unit];
}
