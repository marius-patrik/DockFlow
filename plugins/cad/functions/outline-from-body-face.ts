import type { Point } from './electronics';

/** Board outline from a body face: the face's XY extent (bbox face). */
export function outlineFromBodyFace(bbox: { min: number[]; max: number[] }, insetMm = 0): Point[] {
  const [minX, minY] = [(bbox.min[0] ?? 0) + insetMm, (bbox.min[1] ?? 0) + insetMm];
  const [maxX, maxY] = [(bbox.max[0] ?? 0) - insetMm, (bbox.max[1] ?? 0) - insetMm];
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
}
