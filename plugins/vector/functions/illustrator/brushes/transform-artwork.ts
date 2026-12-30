import type { BrushArtwork, Subpath, Vec } from '../model';

export function transformArtwork(artwork: BrushArtwork, map: (p: Vec) => Vec): Subpath[] {
  return artwork.subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));
}
