import {
  type AppearanceItem,
  type BrushDef,
  nodeSubpaths,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { artworkBounds } from './artwork-bounds';
import { artworkNode } from './artwork-node';
import { sampleSubpath } from './sample-subpath';
import { seededUnit } from './seeded-unit';
import { subpathLength } from './subpath-length';
import { transformArtwork } from './transform-artwork';

/** Scatter brush instances along the path. */
export function scatterNodes(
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
    const total = subpathLength(sp);
    const step = Math.max(2, (artwork.width * brush.spacing) / 100);
    const count = Math.max(1, Math.floor(total / step));
    const samples = sampleSubpath(sp, Math.max(1, total / Math.max(count * 4, 8)));
    for (let i = 0; i < count; i++) {
      const distance = (i + 0.5) * step;
      const sample =
        samples.reduce((best, s) =>
          Math.abs(s.distance - distance) < Math.abs(best.distance - distance) ? s : best,
        ) ?? samples[0];
      if (!sample) continue;
      const rand = seededUnit(distance * 3 + i * 17);
      const scale =
        ((brush.size / 100) *
          (brush.variation === 'random'
            ? 1 - brush.variationAmount / 200 + rand * (brush.variationAmount / 100)
            : 1) *
          (item.stroke?.weight ?? 2)) /
        2;
      const scatterOffset =
        (seededUnit(distance * 5 + i) - 0.5) * 2 * ((brush.scatter / 100) * artwork.height);
      const centre = {
        x: sample.point.x + sample.normal.x * scatterOffset,
        y: sample.point.y + sample.normal.y * scatterOffset,
      };
      const baseAngle =
        brush.rotationRelative === 'path' ? Math.atan2(sample.tangent.y, sample.tangent.x) : 0;
      const angle =
        baseAngle +
        ((brush.rotation +
          (brush.variation === 'random' ? (rand - 0.5) * brush.variationAmount * 1.8 : 0)) *
          Math.PI) /
          180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const subpaths = transformArtwork(artwork, (p) => {
        const local = {
          x: (p.x - origin.x - artwork.width / 2) * scale,
          y: (p.y - origin.y - artwork.height / 2) * scale,
        };
        return {
          x: centre.x + local.x * cos - local.y * sin,
          y: centre.y + local.x * sin + local.y * cos,
        };
      });
      nodes.push(artworkNode(artwork, subpaths, brush, item, doc, `${brush.name} instance`));
    }
  }
  return nodes;
}
