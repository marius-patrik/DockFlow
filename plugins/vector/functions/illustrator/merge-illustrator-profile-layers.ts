import type { IllustratorProfileLayer } from './workspace-settings-types';

/**
 * Merge imported layers into the existing stack by id: an incoming
 * layer replaces the same-id layer in place (keeping its stack
 * position), new ids append in import order, and layers the file
 * does not mention survive.
 */
export function mergeIllustratorProfileLayers(
  existing: IllustratorProfileLayer[],
  incoming: IllustratorProfileLayer[],
): IllustratorProfileLayer[] {
  const merged = [...existing];
  for (const layer of incoming) {
    const index = merged.findIndex((entry) => entry.id === layer.id);
    if (index >= 0) merged[index] = layer;
    else merged.push(layer);
  }
  return merged;
}
