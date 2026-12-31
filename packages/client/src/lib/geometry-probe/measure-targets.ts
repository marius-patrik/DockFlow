import { mid } from './mid';
import type { ProbeInput, ProbeMeasurement, ProbeRect } from './probe-types';
import { targetStatus } from './target-status';

/**
 * Target-size floor (§J): bar-region elements and pinned buttons must
 * be at least `--min-target-size` on their constrained dimension.
 * Absent token = no checks (older callers / headless fixtures).
 */
export function measureTargets(input: ProbeInput): ProbeMeasurement[] {
  const min = input.minTargetSize;
  if (min === undefined || !(min > 0)) return [];
  const out: ProbeMeasurement[] = [];
  const push = (id: string, label: string, rect: ProbeRect, value: number, vertical: boolean) => {
    out.push({
      id,
      kind: 'target-size',
      label,
      value,
      expected: min,
      status: targetStatus(value, min),
      segment: vertical
        ? {
            x1: mid(rect.left, rect.right),
            y1: rect.top,
            x2: mid(rect.left, rect.right),
            y2: rect.bottom,
          }
        : {
            x1: rect.left,
            y1: mid(rect.top, rect.bottom),
            x2: rect.right,
            y2: mid(rect.top, rect.bottom),
          },
    });
  };
  for (const region of input.regions) {
    if (region.axis !== 'x') continue;
    for (const el of region.elements) {
      const height = el.bottom - el.top;
      if (height <= 0) continue;
      push(
        `${region.id}:target:${el.id}`,
        `${region.label}: ${el.label} target height`,
        el,
        height,
        true,
      );
    }
  }
  for (const button of input.pinned?.buttons ?? []) {
    const width = button.right - button.left;
    const height = button.bottom - button.top;
    if (width <= 0 || height <= 0) continue;
    push(
      `pinned:target:${button.id}`,
      `Pinned target: ${button.label}`,
      button,
      Math.min(width, height),
      height <= width,
    );
  }
  return out;
}
