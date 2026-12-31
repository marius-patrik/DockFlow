import type { WindowRect } from './window-types';

/** Window whose rect contains the point (topmost = last), or -1. */
export function windowIndexAtPoint(rects: Array<WindowRect | null>, x: number, y: number): number {
  for (let index = rects.length - 1; index >= 0; index--) {
    const rect = rects[index];
    if (
      rect &&
      x >= rect.x &&
      x <= rect.x + rect.width &&
      y >= rect.y &&
      y <= rect.y + rect.height
    ) {
      return index;
    }
  }
  return -1;
}
