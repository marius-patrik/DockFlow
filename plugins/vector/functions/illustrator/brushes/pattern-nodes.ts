import {
  type AppearanceItem,
  type BrushArtwork,
  type BrushDef,
  nodeSubpaths,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { artworkBounds } from './artwork-bounds';
import { artworkNode } from './artwork-node';
import type { PathSample } from './brush-types';
import { sampleSubpath } from './sample-subpath';
import { subpathLength } from './subpath-length';
import { transformArtwork } from './transform-artwork';
import { unit } from './unit';

/** Pattern brush: side tiles along the path, corner/start/end tiles. */
export function patternNodes(
  doc: VectorDocument,
  node: VectorNode,
  item: AppearanceItem,
  brush: BrushDef,
): VectorNode[] {
  if (!brush.artwork) return [];
  const nodes: VectorNode[] = [];
  const place = (
    artwork: BrushArtwork,
    centre: Vec,
    angle: number,
    tileLength: number,
    name: string,
  ) => {
    const origin = artworkBounds(artwork);
    const scaleX = tileLength / Math.max(artwork.width, 1);
    const scaleY = ((brush.tileScale / 100) * (item.stroke?.weight ?? 2)) / 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const subpaths = transformArtwork(artwork, (p) => {
      const local = {
        x: (p.x - origin.x - artwork.width / 2) * scaleX,
        y: (p.y - origin.y - artwork.height / 2) * scaleY,
      };
      return {
        x: centre.x + local.x * cos - local.y * sin,
        y: centre.y + local.x * sin + local.y * cos,
      };
    });
    nodes.push(artworkNode(artwork, subpaths, brush, item, doc, name));
  };
  for (const sp of nodeSubpaths(node)) {
    const total = subpathLength(sp);
    const naturalTile = Math.max(4, (brush.artwork.width * brush.tileScale) / 100);
    let count = Math.max(1, Math.round(total / naturalTile));
    if (brush.fit === 'approximate') count = Math.max(1, Math.floor(total / naturalTile));
    const tileLength = brush.fit === 'add-space' ? naturalTile : total / count;
    const gap = brush.fit === 'add-space' ? (total - count * naturalTile) / Math.max(count, 1) : 0;
    const samples = sampleSubpath(sp, 2);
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
    if (brush.startArtwork && !sp.closed) {
      const s = atDistance(0);
      place(
        brush.startArtwork,
        s.point,
        Math.atan2(s.tangent.y, s.tangent.x),
        tileLength,
        'Pattern start tile',
      );
    }
    for (let i = 0; i < count; i++) {
      const centreDistance = i * (tileLength + gap) + tileLength / 2;
      if (centreDistance > total) break;
      const sample = atDistance(centreDistance);
      place(
        brush.artwork,
        sample.point,
        Math.atan2(sample.tangent.y, sample.tangent.x),
        tileLength,
        'Pattern tile',
      );
    }
    if (brush.cornerArtwork) {
      // Corner tiles at sharp anchor turns.
      const anchors = sp.anchors;
      for (let i = 1; i < anchors.length - 1; i++) {
        const prevAnchor = anchors[i - 1];
        const anchor = anchors[i];
        const nextAnchor = anchors[i + 1];
        if (!prevAnchor || !anchor || !nextAnchor) continue;
        const a = prevAnchor.point;
        const b = anchor.point;
        const c = nextAnchor.point;
        const d1 = unit({ x: b.x - a.x, y: b.y - a.y });
        const d2 = unit({ x: c.x - b.x, y: c.y - b.y });
        if (d1.x * d2.x + d1.y * d2.y < 0.7) {
          place(
            brush.cornerArtwork,
            b,
            Math.atan2(d1.y + d2.y, d1.x + d2.x),
            tileLength,
            'Pattern corner tile',
          );
        }
      }
    }
    if (brush.endArtwork && !sp.closed) {
      const s = atDistance(total);
      place(
        brush.endArtwork,
        s.point,
        Math.atan2(s.tangent.y, s.tangent.x),
        tileLength,
        'Pattern end tile',
      );
    }
  }
  return nodes;
}
