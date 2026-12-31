import type { ComputedFace } from './live-paint';
import type { VectorNode } from './model';
import { nodeFaceRings } from './node-face-rings';
import { type ClipperLike, pathfinder } from './pathfinder';
import { pointInRing } from './point-in-ring';
import { ringArea } from './ring-area';

/** Planar subdivision of the operands into faces (divide). */
export function computeFaces(c: ClipperLike, nodes: VectorNode[], gap = 0): ComputedFace[] {
  const operands = nodes.map((node) => nodeFaceRings(node, gap));
  const usable = operands.filter((rings) => rings.length > 0);
  const firstUsable = usable[0];
  if (!firstUsable) return [];
  const pieces =
    usable.length === 1
      ? firstUsable.map((ring) => ({ rings: [ring], operand: 0 }))
      : pathfinder(c, 'divide', usable);
  // Divide emits one piece per ring; hole rings wind opposite to outer
  // rings, so reattach each hole to the smallest outer face containing it.
  const rings = pieces.flatMap((piece) =>
    piece.rings.flatMap((ring) => {
      const pts = ring.map(([x, y]) => ({ x, y }));
      const area = ringArea(pts);
      return Math.abs(area) < 0.01 ? [] : [{ pts, area, operand: piece.operand }];
    }),
  );
  const outerSign = rings.length && (rings[0]?.area ?? 0) < 0 ? -1 : 1;
  const faces: ComputedFace[] = rings
    .filter((r) => Math.sign(r.area) === outerSign)
    .map((r) => ({ rings: [r.pts], operand: r.operand, area: Math.abs(r.area) }));
  for (const hole of rings.filter((r) => Math.sign(r.area) !== outerSign)) {
    const holeFirst = hole.pts[0];
    const host = faces
      .filter((f) => {
        const faceOuter = f.rings[0];
        return (
          holeFirst !== undefined && faceOuter !== undefined && pointInRing(holeFirst, faceOuter)
        );
      })
      .sort((a, b) => a.area - b.area)[0];
    if (host) {
      host.rings.push(hole.pts);
      host.area -= Math.abs(hole.area);
    } else {
      faces.push({ rings: [hole.pts], operand: hole.operand, area: Math.abs(hole.area) });
    }
  }
  return faces.sort((a, b) => b.area - a.area);
}
