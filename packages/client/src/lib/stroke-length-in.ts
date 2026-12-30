import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';

export function strokeLengthIn(points: InkPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(
      (points[i]?.x ?? 0) - (points[i - 1]?.x ?? 0),
      (points[i]?.y ?? 0) - (points[i - 1]?.y ?? 0),
    );
  return total;
}
