import type { Subpath } from './model';
import type { TrimMarkOptions } from './path-operations';

/** Crop/trim mark lines around a bounds rectangle. */
export function trimMarkSubpaths(
  bounds: { x: number; y: number; width: number; height: number },
  options: TrimMarkOptions,
): Subpath[] {
  const { offset, length } = options;
  const x1 = bounds.x;
  const y1 = bounds.y;
  const x2 = bounds.x + bounds.width;
  const y2 = bounds.y + bounds.height;
  const line = (ax: number, ay: number, bx: number, by: number): Subpath => ({
    closed: false,
    anchors: [{ point: { x: ax, y: ay } }, { point: { x: bx, y: by } }],
  });
  return [
    line(x1, y1 - offset - length, x1, y1 - offset),
    line(x1 - offset - length, y1, x1 - offset, y1),
    line(x2, y1 - offset - length, x2, y1 - offset),
    line(x2 + offset, y1, x2 + offset + length, y1),
    line(x1, y2 + offset, x1, y2 + offset + length),
    line(x1 - offset - length, y2, x1 - offset, y2),
    line(x2, y2 + offset, x2, y2 + offset + length),
    line(x2 + offset, y2, x2 + offset + length, y2),
  ];
}
