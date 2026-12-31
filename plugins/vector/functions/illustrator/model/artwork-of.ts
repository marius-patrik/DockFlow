import { fillItem } from './fill-item';
import type { BrushArtwork, Subpath } from './model-types';
import { solidPaint } from './solid-paint';

export const artworkOf = (subpaths: Subpath[], color: string): BrushArtwork => {
  const pts = subpaths.flatMap((sp) => sp.anchors.map((a) => a.point));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    subpaths,
    appearance: { items: [fillItem(solidPaint(color))], opacity: 1 },
    width: Math.max(...xs) - Math.min(...xs) || 1,
    height: Math.max(...ys) - Math.min(...ys) || 1,
  };
};
