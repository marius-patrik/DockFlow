import { UNIT_TO_PT } from './perspective';
import { rulerStep } from './ruler-step';
import type { RulerTick, RulerUnit } from './view-system';
import { finite } from './view-system-finite';

/**
 * Ticks covering [startPt, endPt] (document points). Major ticks carry
 * labels measured from `originPt` (global origin, or the active
 * artboard's corner for artboard rulers); 4 minor ticks per major.
 */
export function rulerTicks(
  startPt: number,
  endPt: number,
  unit: RulerUnit,
  originPt: number,
  scale: number,
): RulerTick[] {
  const ptPerUnit = UNIT_TO_PT[unit] ?? 1;
  const majorPt = rulerStep(unit, scale) * ptPerUnit;
  const minorPt = majorPt / 5;
  const lo = Math.min(finite(startPt, 0), finite(endPt, 0));
  const hi = Math.max(finite(startPt, 0), finite(endPt, 0));
  const origin = finite(originPt, 0);
  const ticks: RulerTick[] = [];
  const first = Math.ceil((lo - origin) / minorPt);
  const last = Math.floor((hi - origin) / minorPt);
  for (let i = first; i <= last && ticks.length < 2000; i++) {
    const position = origin + i * minorPt;
    const major = ((i % 5) + 5) % 5 === 0;
    const value = (position - origin) / ptPerUnit;
    ticks.push({
      position,
      major,
      label: major ? String(Math.round(value * 100) / 100) : '',
    });
  }
  return ticks;
}
