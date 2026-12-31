/**
 * Footprint bounding box over pads + non-text graphics (slice 13).
 * Structural parameter so checker/editor share it without a cycle.
 */
import type { FootprintGraphicDef } from './footprint-file';

export function footprintBounds(footprint: {
  pads: Array<{ x: number; y: number; width: number; height: number }>;
  graphics: FootprintGraphicDef[];
}): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const pad of footprint.pads) {
    grow(pad.x - pad.width / 2, pad.y - pad.height / 2);
    grow(pad.x + pad.width / 2, pad.y + pad.height / 2);
  }
  for (const graphic of footprint.graphics) {
    if (graphic.kind === 'fp_text') continue;
    grow(graphic.start[0], graphic.start[1]);
    grow(graphic.end[0], graphic.end[1]);
    for (const point of graphic.points ?? []) grow(point[0], point[1]);
  }
  if (!Number.isFinite(minX)) return { minX: -1, minY: -1, maxX: 1, maxY: 1 };
  return { minX, minY, maxX, maxY };
}
