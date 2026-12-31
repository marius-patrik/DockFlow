import type { GridLine } from './view-system';
import { clamp } from './view-system-clamp';

/** Grid lines inside a rect; subdivisions split each spacing cell. */
export function gridLines(
  rect: { x: number; y: number; width: number; height: number },
  spacing: number,
  subdivisions: number,
): GridLine[] {
  const cell = clamp(spacing, 1, 10000);
  const subs = Math.round(clamp(subdivisions, 1, 50));
  const minor = cell / subs;
  const lines: GridLine[] = [];
  const axis = (orientation: GridLine['orientation'], start: number, end: number): void => {
    const first = Math.ceil(start / minor);
    const last = Math.floor(end / minor);
    for (let i = first; i <= last && lines.length < 4000; i++) {
      lines.push({ orientation, position: i * minor, major: ((i % subs) + subs) % subs === 0 });
    }
  };
  axis('vertical', rect.x, rect.x + rect.width);
  axis('horizontal', rect.y, rect.y + rect.height);
  return lines;
}
