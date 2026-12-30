import type { Subpath } from './model';

/** Average anchors: move every anchor of the given subpaths to the mean on the chosen axes. */
export function averageAnchors(
  subpaths: Subpath[],
  axis: 'horizontal' | 'vertical' | 'both',
): Subpath[] {
  const points = subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  if (points.length === 0) return subpaths;
  const mean = {
    x: points.reduce((s, p) => s + p.x, 0) / points.length,
    y: points.reduce((s, p) => s + p.y, 0) / points.length,
  };
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      ...a,
      point: {
        x: axis === 'vertical' ? a.point.x : mean.x,
        y: axis === 'horizontal' ? a.point.y : mean.y,
      },
    })),
  }));
}
