import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';
import { simplifyPlan } from './simplify-plan';

export function textureCachePlan(document: BlenderSceneDocument, state: BlenderPerformance) {
  const plan = simplifyPlan(document, state);
  const budgetBytes = state.textureCache.budgetMb * 1_048_576;
  const entries = plan.images.map((image) => ({
    ...image,
    lastUsed: state.textureCache.lastUsed[image.id] ?? 0,
    useCount: state.textureCache.useCounts[image.id] ?? 0,
  }));
  // Eviction candidates first: LRU = oldest last-used, LFU = fewest uses.
  const evictionOrder = [...entries].sort((a, b) =>
    state.textureCache.eviction === 'lru'
      ? a.lastUsed - b.lastUsed || a.id.localeCompare(b.id)
      : a.useCount - b.useCount || a.lastUsed - b.lastUsed || a.id.localeCompare(b.id),
  );
  let residentBytes = entries.reduce((sum, e) => sum + e.bytes, 0);
  const evict: string[] = [];
  for (const entry of evictionOrder) {
    if (residentBytes <= budgetBytes) break;
    evict.push(entry.id);
    residentBytes -= entry.bytes;
  }
  return {
    budgetMb: state.textureCache.budgetMb,
    eviction: state.textureCache.eviction,
    entries,
    totalBytes: entries.reduce((sum, e) => sum + e.bytes, 0),
    residentBytes,
    evict,
    resident: entries.filter((e) => !evict.includes(e.id)).map((e) => e.id),
  };
}
