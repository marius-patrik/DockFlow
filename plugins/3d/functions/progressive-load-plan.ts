import { objectGeometry } from './object-geometry';
import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';

export function progressiveLoadPlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const ordered = [...(document.objects ?? [])].sort((a, b) =>
    a.visible === b.visible ? a.name.localeCompare(b.name) : a.visible ? -1 : 1,
  );
  const perBatch = state.load.progressive ? state.load.objectsPerBatch : ordered.length || 1;
  const batches = [];
  let cumulative = 0;
  for (let i = 0; i < ordered.length; i += perBatch) {
    const slice = ordered.slice(i, i + perBatch);
    const bytes = slice.reduce((sum, o) => sum + objectGeometry(o).bytes, 0);
    cumulative += bytes;
    batches.push({
      index: batches.length,
      objectIds: slice.map((o) => o.id),
      bytes,
      cumulativeBytes: cumulative,
      placeholders: state.load.placeholderBounds
        ? slice.map((o) => ({
            id: o.id,
            center: o.transform.position,
            size: o.transform.scale.map((v) => Math.abs(v) * 2),
          }))
        : [],
    });
  }
  return { progressive: state.load.progressive, batches, totalObjects: ordered.length };
}
