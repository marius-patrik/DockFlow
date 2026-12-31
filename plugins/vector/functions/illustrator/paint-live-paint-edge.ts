import { livePaintHit } from './live-paint-hit';
import { updateLivePaint } from './live-paint-update-live-paint';
import type { Paint, Vec, VectorDocument } from './model';

/** Paint the edge under `point` (or by id) with `stroke` (null clears). */
export function paintLivePaintEdge(
  doc: VectorDocument,
  groupId: string,
  target: { point?: Vec | undefined; edgeId?: string | undefined; tolerance?: number | undefined },
  stroke: Paint | null,
  weight?: number,
): { document: VectorDocument; edgeId: string | null } {
  const edgeId =
    target.edgeId ??
    (target.point ? livePaintHit(doc, groupId, target.point, target.tolerance ?? 6).edgeId : null);
  if (!edgeId) return { document: doc, edgeId: null };
  return {
    document: updateLivePaint(doc, groupId, (spec) => ({
      ...spec,
      edges: spec.edges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              stroke: stroke ? structuredClone(stroke) : null,
              weight: weight ?? e.weight,
            }
          : e,
      ),
    })),
    edgeId,
  };
}
