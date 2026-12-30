import { envelopeMapPoint } from '../envelope-map-point';
import { nodeBounds, nodeSubpaths, type VectorDocument } from '../model';
import { evaluateNodes } from './evaluate-nodes';
import type { Context, EvaluatedNode, GroupNodeT } from './evaluate-types';
import { mapEvaluatedGeometry } from './map-evaluated-geometry';
import { toPathNode } from './to-path-node';

export function evaluateEnvelope(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.envelope;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const bounds = nodeBounds({ ...node, envelope: undefined });
  const contents = evaluateNodes(doc, node.children, ctx);
  const segment = Math.max(Math.min(bounds.width, bounds.height) / (24 * (spec.fidelity / 100)), 2);
  const mapped = mapEvaluatedGeometry(
    contents,
    (point) => envelopeMapPoint(spec, bounds, point),
    segment,
  );
  // Envelope options (§14): preserveShape keeps each object rigid (moved by
  // its centroid's envelope displacement); distortPattern/distortGradient
  // off leaves those paints registered to the object instead of the warp.
  return mapped.map((entry, index) => {
    let node = entry.node;
    if (spec.preserveShape) {
      const original = contents[index]?.node;
      if (original) {
        const b = nodeBounds(original);
        const centroid = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        const moved = envelopeMapPoint(spec, bounds, centroid);
        const dx = moved.x - centroid.x;
        const dy = moved.y - centroid.y;
        node = toPathNode(
          original,
          nodeSubpaths(original).map((sp) => ({
            closed: sp.closed,
            anchors: sp.anchors.map((a) => ({
              ...a,
              point: { x: a.point.x + dx, y: a.point.y + dy },
              inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : undefined,
              outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : undefined,
            })),
          })),
          original.appearance,
        );
      }
    }
    if (!spec.distortPattern || !spec.distortGradient || !spec.distortAppearance) {
      node = {
        ...node,
        appearance: {
          ...node.appearance,
          items: node.appearance.items.map((item) => {
            if (!item.paint) return item;
            if (item.paint.type === 'pattern' && !spec.distortPattern)
              return { ...item, paint: { ...item.paint, rotation: 0, offsetX: 0, offsetY: 0 } };
            if (item.paint.type === 'gradient' && !spec.distortGradient)
              return { ...item, paint: { ...item.paint, vector: undefined } };
            return item;
          }),
          effects: spec.distortAppearance ? node.appearance.effects : undefined,
        },
      };
    }
    return { ...entry, node };
  });
}
