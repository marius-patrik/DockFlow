import { colorToRgba01 } from '../../../functions/illustrator/color-to-rgba01';
import type { MaskShape } from '../../../functions/illustrator/evaluate';
import { evaluateDocument } from '../../../functions/illustrator/evaluate/evaluate-document';
import type { EvaluatedNode } from '../../../functions/illustrator/evaluate/evaluate-types';
import { flattenSubpath } from '../../../functions/illustrator/flatten-subpath';
import type { Rgba01 } from '../../../functions/illustrator/gradients';
import type { BlendMode, Vec } from '../../../functions/illustrator/model';
import type { VectorDocument } from '../../../functions/illustrator/model/model-entities';
import { nodeBounds } from '../../../functions/illustrator/model/node-bounds';
import { nodeSubpaths } from '../../../functions/illustrator/model/node-subpaths';
import { paintColorAt } from '../../../functions/illustrator/paint-color-at';
import type { VectorBlackDisplay } from '../../../functions/illustrator/resolve-vector-black-display';
import { displayRgbaForVectorBlack } from '../../../functions/illustrator/resolve-vector-black-display';
import { earClip } from './ear-clip';
import { vecAt } from './part-01-vec-at';
import { strokePolygons } from './stroke-polygons';
import { subdivide } from './subdivide';
import { triangulateRings } from './triangulate-rings';

export interface Vertex {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface VertexBatch {
  blendMode: BlendMode;
  vertices: Vertex[];
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

export interface ViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}
export function buildVertexBatches(
  doc: VectorDocument,
  selectedId: string | null,
  blackDisplay: VectorBlackDisplay = 'rich',
): VertexBatch[] {
  const batches: VertexBatch[] = [];
  let currentKey = '';
  const identity = new WeakMap<object, number>();
  let identityCounter = 0;
  const idOf = (value?: object) => {
    if (!value) return 0;
    let id = identity.get(value);
    if (!id) {
      identityCounter += 1;
      id = identityCounter;
      identity.set(value, id);
    }
    return id;
  };
  const push = (blendMode: BlendMode, p: Vec, colour: Rgba01, evaluated?: EvaluatedNode) => {
    const key = evaluated
      ? `${blendMode}|${idOf(evaluated.clipPolygons)}|${idOf(evaluated.maskShapes)}|${evaluated.maskInvert ? 'i' : ''}|${evaluated.maskClip ? 'k' : ''}`
      : blendMode;
    let batch = batches[batches.length - 1];
    if (!batch || key !== currentKey) {
      batch = {
        blendMode,
        vertices: [],
        clipPolygons: evaluated?.clipPolygons,
        maskShapes: evaluated?.maskShapes,
        maskInvert: evaluated?.maskInvert,
        maskClip: evaluated?.maskClip,
      };
      batches.push(batch);
      currentKey = key;
    }
    batch.vertices.push({ x: p.x, y: p.y, r: colour.r, g: colour.g, b: colour.b, a: colour.a });
  };
  for (const board of doc.artboards) {
    if (doc.transparencyGrid.show) {
      // Transparency checkerboard (Document Setup grid size/colours).
      const size = Math.max(4, doc.transparencyGrid.size);
      const light = colorToRgba01(doc.transparencyGrid.light);
      const dark = colorToRgba01(doc.transparencyGrid.dark);
      for (let y = board.y; y < board.y + board.height; y += size) {
        for (let x = board.x; x < board.x + board.width; x += size) {
          const checker =
            (Math.floor((x - board.x) / size) + Math.floor((y - board.y) / size)) % 2 === 0;
          const w = Math.min(size, board.x + board.width - x);
          const h = Math.min(size, board.y + board.height - y);
          const corners = [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h },
          ];
          for (const pt of earClip(corners)) push('normal', pt, checker ? light : dark);
        }
      }
    } else {
      const corners = [
        { x: board.x, y: board.y },
        { x: board.x + board.width, y: board.y },
        { x: board.x + board.width, y: board.y + board.height },
        { x: board.x, y: board.y + board.height },
      ];
      for (const pt of earClip(corners)) push('normal', pt, { r: 1, g: 1, b: 1, a: 1 });
    }
  }
  // Groups, symbols, brushes and width profiles arrive evaluated.
  for (const evaluated of evaluateDocument(doc)) {
    const node = evaluated.node;
    // Placed images draw as a DOM overlay in the panel (pixel artwork);
    // the GPU batch carries vector geometry only.
    if (node.kind === 'image') continue;
    const bounds = nodeBounds(node);
    const subpaths = nodeSubpaths(node);
    // Stack is stored top-first; paint bottom-to-top.
    for (const item of [...node.appearance.items].reverse()) {
      if (!item.visible || item.paint.type === 'none') continue;
      const opacity = node.appearance.opacity * item.opacity;
      if (item.kind === 'fill') {
        const rings = subpaths.filter((sp) => sp.closed).map((sp) => flattenSubpath(sp));
        const maxEdge =
          item.paint.type === 'pattern' ? 6 : item.paint.type === 'gradient' ? 18 : Infinity;
        const filled = triangulateRings(
          rings,
          node.kind === 'path' ? (node.fillRule ?? 'nonzero') : 'nonzero',
        );
        const triangles = maxEdge === Infinity ? filled : subdivide(filled, maxEdge);
        for (const pt of triangles) {
          push(
            item.blendMode,
            pt,
            displayRgbaForVectorBlack(
              paintColorAt(item.paint, pt, bounds, doc.swatches, opacity),
              blackDisplay,
            ),
            evaluated,
          );
        }
        continue;
      }
      for (const sp of subpaths) {
        const pts = flattenSubpath(sp);
        if (item.stroke) {
          for (const polygon of strokePolygons(pts, sp.closed, item.stroke)) {
            const triangles =
              item.paint.type === 'solid' ? earClip(polygon) : subdivide(earClip(polygon), 14);
            for (const pt of triangles) {
              // Gradient-on-stroke along/across: stroke-local coordinates
              // from the nearest centreline segment (parity §8).
              let context: { strokeU?: number; strokeV?: number } = {};
              if (
                item.paint.type === 'gradient' &&
                (item.paint.strokeMode === 'along' || item.paint.strokeMode === 'across') &&
                pts.length > 1
              ) {
                let best = { d: Number.POSITIVE_INFINITY, u: 0, side: 0 };
                let travelled = 0;
                const total =
                  pts.reduce(
                    (sum, q, i) =>
                      i === 0
                        ? sum
                        : sum + Math.hypot(q.x - vecAt(pts, i - 1).x, q.y - vecAt(pts, i - 1).y),
                    0,
                  ) || 1;
                for (let i = 0; i < pts.length - 1; i++) {
                  const a = vecAt(pts, i);
                  const b = vecAt(pts, i + 1);
                  const dx = b.x - a.x;
                  const dy = b.y - a.y;
                  const len = Math.hypot(dx, dy) || 1e-9;
                  const t = Math.min(
                    1,
                    Math.max(0, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (len * len)),
                  );
                  const cx = a.x + dx * t;
                  const cy = a.y + dy * t;
                  const d = Math.hypot(pt.x - cx, pt.y - cy);
                  if (d < best.d)
                    best = {
                      d,
                      u: (travelled + len * t) / total,
                      side: Math.sign(dx * (pt.y - cy) - dy * (pt.x - cx)) || 1,
                    };
                  travelled += len;
                }
                context = {
                  strokeU: best.u,
                  strokeV: Math.min(
                    1,
                    Math.max(0, 0.5 + (best.side * best.d) / Math.max(item.stroke.weight, 1)),
                  ),
                };
              }
              push(
                item.blendMode,
                pt,
                displayRgbaForVectorBlack(
                  paintColorAt(item.paint, pt, bounds, doc.swatches, opacity, context),
                  blackDisplay,
                ),
                evaluated,
              );
            }
          }
        }
      }
    }
  }
  const selected = doc.nodes.find((n) => n.id === selectedId);
  if (selected) {
    for (const sp of nodeSubpaths(selected)) {
      for (const anchor of sp.anchors) {
        const size = 3;
        const square = [
          { x: anchor.point.x - size, y: anchor.point.y - size },
          { x: anchor.point.x + size, y: anchor.point.y - size },
          { x: anchor.point.x + size, y: anchor.point.y + size },
          { x: anchor.point.x - size, y: anchor.point.y + size },
        ];
        for (const pt of earClip(square)) push('normal', pt, { r: 0.1, g: 0.45, b: 1, a: 1 });
      }
    }
  }
  return batches.filter((b) => b.vertices.length > 0);
}
