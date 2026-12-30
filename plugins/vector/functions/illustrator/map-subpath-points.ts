import type { Subpath, Vec } from './model';

export function mapSubpathPoints(subpaths: Subpath[], map: (p: Vec) => Vec): Subpath[] {
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));
}
