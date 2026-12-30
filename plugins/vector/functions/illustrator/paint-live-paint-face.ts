import { livePaintHit } from './live-paint-hit';
import { updateLivePaint } from './live-paint-update-live-paint';
import type { Paint, Vec, VectorDocument } from './model';

/** Paint the face under `point` (or by id) with `fill` (null clears). */
export function paintLivePaintFace(
  doc: VectorDocument,
  groupId: string,
  target: { point?: Vec | undefined; faceId?: string | undefined },
  fill: Paint | null,
): { document: VectorDocument; faceId: string | null } {
  const faceId =
    target.faceId ?? (target.point ? livePaintHit(doc, groupId, target.point, 0).faceId : null);
  if (!faceId) return { document: doc, faceId: null };
  return {
    document: updateLivePaint(doc, groupId, (spec) => ({
      ...spec,
      faces: spec.faces.map((f) =>
        f.id === faceId ? { ...f, fill: fill ? structuredClone(fill) : null } : f,
      ),
    })),
    faceId,
  };
}
