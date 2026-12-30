import type { DocumentUnit } from './lifecycle';
import { pointsToUnit } from './points-to-unit';

export function formatLength(points: number, unit: DocumentUnit): string {
  if (unit === 'ft-in') {
    const totalInches = points / 72;
    const feet = Math.trunc(totalInches / 12);
    const inches = Math.round((totalInches - feet * 12) * 100) / 100;
    return `${feet}'${inches}"`;
  }
  const value = Math.round(pointsToUnit(points, unit) * 100) / 100;
  return `${value}${unit}`;
}
