import type { BlendSpec } from './model';
import type { SpineEdit } from './transform-system';

export function editBlendSpine(spec: BlendSpec, edit: SpineEdit): BlendSpec {
  const anchors = spec.spine?.[0]?.anchors ?? [];
  switch (edit.kind) {
    case 'set':
      return { ...spec, spine: edit.spine };
    case 'move-point':
      return {
        ...spec,
        spine: [
          {
            closed: false,
            anchors: anchors.map((a, i) => (i === edit.index ? { ...a, point: edit.to } : a)),
          },
        ],
      };
    case 'add-point': {
      // Insert at the nearest segment so spine order stays along the path.
      let best = anchors.length;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i + 1 < anchors.length; i++) {
        const anchorA = anchors[i];
        const anchorB = anchors[i + 1];
        if (!anchorA || !anchorB) continue;
        const mid = {
          x: (anchorA.point.x + anchorB.point.x) / 2,
          y: (anchorA.point.y + anchorB.point.y) / 2,
        };
        const dist = Math.hypot(mid.x - edit.at.x, mid.y - edit.at.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = i + 1;
        }
      }
      const next = [...anchors];
      next.splice(best, 0, { point: edit.at });
      return { ...spec, spine: [{ closed: false, anchors: next }] };
    }
    case 'delete-point':
      return {
        ...spec,
        spine: [{ closed: false, anchors: anchors.filter((_, i) => i !== edit.index) }],
      };
  }
}
