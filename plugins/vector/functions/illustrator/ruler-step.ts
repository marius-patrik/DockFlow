import { clampScale } from './clamp-scale';
import { UNIT_TO_PT } from './perspective';
import type { RulerUnit } from './view-system';

/** Nice major-step (in ruler units) whose screen spacing is >= 48px. */
export function rulerStep(unit: RulerUnit, scale: number): number {
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
  const ptPerUnit = UNIT_TO_PT[unit] ?? 1;
  for (const step of steps) {
    if (step * ptPerUnit * clampScale(scale) >= 48) return step;
  }
  return 1000;
}
