import type { EffectBounds } from './effects';
import type { Subpath } from './model';

export const ellipseSubpaths = (b: EffectBounds): Subpath[] => {
  const rx = b.width / 2;
  const ry = b.height / 2;
  const cx = b.x + rx;
  const cy = b.y + ry;
  const k = 0.5522847498;
  const anchor = (px: number, py: number, hx: number, hy: number) => ({
    point: { x: px, y: py },
    smooth: true,
    inHandle: { x: px - hx, y: py - hy },
    outHandle: { x: px + hx, y: py + hy },
  });
  return [
    {
      closed: true,
      anchors: [
        anchor(cx + rx, cy, 0, ry * k),
        anchor(cx, cy + ry, -rx * k, 0),
        anchor(cx - rx, cy, 0, -ry * k),
        anchor(cx, cy - ry, rx * k, 0),
      ],
    },
  ];
};
