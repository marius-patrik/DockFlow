import type { DepsgraphChangeKind } from './performance';
import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';

/** Tagged dependency-graph update plan: transform-only edits skip
 * geometry re-evaluation; dependents follow parent links; parallel
 * batches are topological levels capped at the worker count. */
export function depsgraphPlan(
  document: BlenderSceneDocument,
  state: BlenderPerformance,
  changedIds: string[] = [],
  kind: DepsgraphChangeKind = 'transform',
) {
  const objects = document.objects ?? [];
  const byId = new Map(objects.map((o) => [o.id, o]));
  const children = new Map<string, string[]>();
  for (const object of objects) {
    if (object.parentId && byId.has(object.parentId)) {
      const list = children.get(object.parentId) ?? [];
      list.push(object.id);
      children.set(object.parentId, list);
    }
  }
  const seeds = changedIds.filter((id) => byId.has(id));
  const level = new Map<string, number>();
  const queue = seeds.map((id) => ({ id, depth: 0 }));
  while (queue.length) {
    const { id, depth } = queue.shift() as { id: string; depth: number };
    if ((level.get(id) ?? -1) >= depth && level.has(id)) continue;
    level.set(id, Math.max(level.get(id) ?? 0, depth));
    for (const child of children.get(id) ?? []) queue.push({ id: child, depth: depth + 1 });
  }
  const tagged = [...level.entries()].map(([id, depth]) => ({
    id,
    name: byId.get(id)?.name ?? id,
    depth,
    reevaluateGeometry: kind === 'geometry',
    reevaluateTransform: kind === 'transform' || kind === 'geometry',
    reevaluateMaterial: kind === 'material',
  }));
  const maxDepth = tagged.reduce((m, t) => Math.max(m, t.depth), -1);
  const batches: string[][] = [];
  for (let depth = 0; depth <= maxDepth; depth++) {
    const atLevel = tagged.filter((t) => t.depth === depth).map((t) => t.id);
    const width = state.depsgraph.parallelEvaluation ? state.depsgraph.workerCount : 1;
    for (let i = 0; i < atLevel.length; i += width) batches.push(atLevel.slice(i, i + width));
  }
  return {
    kind,
    changedIds: seeds,
    tagged,
    geometryReevaluations: tagged.filter((t) => t.reevaluateGeometry).length,
    skippedGeometry: kind === 'transform' ? tagged.length : 0,
    parallelEvaluation: state.depsgraph.parallelEvaluation,
    workerCount: state.depsgraph.workerCount,
    batches,
  };
}
