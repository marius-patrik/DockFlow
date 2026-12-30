import type { Vec } from './model';
import { clamp } from './shapes-clamp';

/** Tilde-drag: duplicate positions stepped along the drag vector. */
export function tildeDuplicateOffsets(drag: Vec, count: number): Vec[] {
  const n = clamp(Math.round(count), 0, 1000);
  return Array.from({ length: n }, (_, i) => {
    const t = n === 0 ? 0 : (i + 1) / (n + 1);
    return { x: drag.x * t, y: drag.y * t };
  });
}
