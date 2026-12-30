import type { BrushArtwork } from '../model';

export function artworkBounds(artwork: BrushArtwork): { x: number; y: number } {
  const pts = artwork.subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  return {
    x: Math.min(...pts.map((p) => p.x)),
    y: Math.min(...pts.map((p) => p.y)),
  };
}
