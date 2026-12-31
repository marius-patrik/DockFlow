import {
  type AppearanceItem,
  type BrushDef,
  nodeSubpaths,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { artworkBounds } from './artwork-bounds';
import { artworkNode } from './artwork-node';
import type { PathSample } from './brush-types';
import { sampleSubpath } from './sample-subpath';
import { transformArtwork } from './transform-artwork';

/** Art brush: artwork stretched (or proportionally scaled) along the path. */
export function artNodes(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
  brush: BrushDef,
): VectorNode[] {
  if (!brush.artwork) return [];
  const artwork = brush.artwork;
  const origin = artworkBounds(artwork);
  const nodes: VectorNode[] = [];
  for (const sp of nodeSubpaths(node)) {
    const samples = sampleSubpath(sp, 2);
    if (samples.length < 2) continue;
    const total = samples[samples.length - 1]?.distance || 1;
    const atDistance = (distance: number): PathSample => {
      let best = samples[0];
      for (const s of samples)
        if (!best || Math.abs(s.distance - distance) < Math.abs(best.distance - distance)) best = s;
      return (
        best ?? {
          point: { x: 0, y: 0 },
          tangent: { x: 1, y: 0 },
          normal: { x: 0, y: 1 },
          distance: 0,
          t: 0,
        }
      );
    };
    const flip = brush.direction === 'right-to-left' || brush.direction === 'bottom-to-top';
    const vertical = brush.direction === 'top-to-bottom' || brush.direction === 'bottom-to-top';
    const scaleY =
      brush.scaleMode === 'proportional'
        ? total / Math.max(artwork.width, 1)
        : ((item.stroke?.weight ?? 2) / 2) * (brush.size / 100);
    const subpaths = transformArtwork(artwork, (p) => {
      const alongArt = vertical
        ? (p.y - origin.y) / Math.max(artwork.height, 1)
        : (p.x - origin.x) / Math.max(artwork.width, 1);
      const acrossArt = vertical
        ? p.x - origin.x - artwork.width / 2
        : p.y - origin.y - artwork.height / 2;
      const t = flip ? 1 - alongArt : alongArt;
      const sample = atDistance(t * total);
      return {
        x: sample.point.x + sample.normal.x * acrossArt * scaleY,
        y: sample.point.y + sample.normal.y * acrossArt * scaleY,
      };
    });
    nodes.push(artworkNode(artwork, subpaths, brush, item, doc, `${brush.name} stroke`));
  }
  return nodes;
}
