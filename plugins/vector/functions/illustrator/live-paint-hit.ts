import { findGroup } from './live-paint-find-group';
import type { Vec, VectorDocument } from './model';
import { pointInFace } from './point-in-face';
import { pointSegmentDistance } from './point-segment-distance';

/** Face/edge under a point in a Live Paint group (hover/selection). */
export function livePaintHit(
  doc: VectorDocument,
  groupId: string,
  point: Vec,
  tolerance = 4,
): { faceId: string | null; edgeId: string | null } {
  const group = findGroup(doc, groupId);
  const spec = group?.livePaint;
  if (!spec) return { faceId: null, edgeId: null };
  let edgeId: string | null = null;
  let best = tolerance;
  for (const edge of spec.edges)
    for (let i = 0; i + 1 < edge.points.length; i++) {
      const edgeA = edge.points[i];
      const edgeB = edge.points[i + 1];
      if (!edgeA || !edgeB) continue;
      const { d } = pointSegmentDistance(point, edgeA, edgeB);
      if (d < best) {
        best = d;
        edgeId = edge.id;
      }
    }
  const face = [...spec.faces].reverse().find((f) => pointInFace(point, f.rings));
  return { faceId: face?.id ?? null, edgeId };
}
