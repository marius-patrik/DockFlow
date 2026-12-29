import { describe, expect, test } from 'bun:test';
import { computeTilingRects } from '@/lib/window-manager/compute-tiling-rects';
import { TILING_LAYOUTS } from '@/lib/window-manager/window-types';

/**
 * Exact-partition invariant (TODO row 12): every layout's rects stay
 * inside the area, never overlap (monocle excepted), and never go
 * negative — at any count/gap, including odd-sized areas where nested
 * BSP/spiral splits used to drift past the edge a pixel per level and
 * spiral's tail went negative.
 */
describe('computeTilingRects exact partition', () => {
  const areas = [
    { x: 0, y: 0, width: 1600, height: 900 },
    { x: 10, y: 20, width: 801, height: 601 },
    { x: 0, y: 0, width: 320, height: 240 },
  ];
  for (const { id } of TILING_LAYOUTS) {
    test(`${id}: inside area, no overlap, non-negative`, () => {
      for (let count = 1; count <= 24; count++) {
        for (const gap of [0, 8, 16]) {
          for (const area of areas) {
            const rects = computeTilingRects(id, count, area, gap);
            expect(rects).toHaveLength(count);
            for (const rect of rects) {
              expect(rect.width).toBeGreaterThanOrEqual(0);
              expect(rect.height).toBeGreaterThanOrEqual(0);
              expect(rect.x).toBeGreaterThanOrEqual(area.x);
              expect(rect.y).toBeGreaterThanOrEqual(area.y);
              expect(rect.x + rect.width).toBeLessThanOrEqual(area.x + area.width);
              expect(rect.y + rect.height).toBeLessThanOrEqual(area.y + area.height);
            }
            if (id === 'monocle') continue;
            for (let i = 0; i < count; i++) {
              for (let j = i + 1; j < count; j++) {
                const a = rects[i]!;
                const b = rects[j]!;
                const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
                const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
                expect(overlapX <= 0 || overlapY <= 0).toBe(true);
              }
            }
          }
        }
      }
    });
  }

  test('columns partition sums exactly to the area width', () => {
    const rects = computeTilingRects('columns', 3, { x: 0, y: 0, width: 801, height: 100 }, 8);
    const total = rects.reduce((sum, rect) => sum + rect.width, 0) + 8 * 2;
    expect(total).toBe(801);
    expect(rects[2]!.x + rects[2]!.width).toBe(801);
  });
});
