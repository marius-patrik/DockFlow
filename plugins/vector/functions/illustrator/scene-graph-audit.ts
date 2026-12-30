import { arr } from './core-engine-arr';
import { flattenNodes } from './core-engine-flatten-nodes';
import { rec } from './core-engine-rec';
import { str } from './core-engine-str';

export function sceneGraphAudit(doc: unknown) {
  const d = rec(doc);
  const flat = flattenNodes(doc);
  const layerIds = new Set(
    arr(d.layers)
      .map((l) => str(rec(l).id))
      .filter(Boolean),
  );
  const seen = new Map<string, number>();
  for (const f of flat) if (f.id) seen.set(f.id, (seen.get(f.id) ?? 0) + 1);
  const duplicateIds = [...seen.entries()].filter(([, c]) => c > 1).map(([id]) => id);
  const missingIds = flat.filter((f) => !f.id).length;
  const orphanLayerRefs = flat.filter((f) => f.layerId && !layerIds.has(f.layerId)).length;
  const kinds: Record<string, number> = {};
  for (const f of flat) kinds[f.kind] = (kinds[f.kind] ?? 0) + 1;
  return {
    artboards: arr(d.artboards).length,
    layers: layerIds.size,
    objects: flat.length,
    topLevel: arr(d.nodes).length,
    maxDepth: flat.reduce((m, f) => Math.max(m, f.depth), 0),
    kinds,
    duplicateIds,
    missingIds,
    orphanLayerRefs,
    stableIds: duplicateIds.length === 0 && missingIds === 0,
  };
}
