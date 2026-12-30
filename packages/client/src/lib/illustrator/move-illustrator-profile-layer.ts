import type { IllustratorProfileLayer } from './workspace-settings-types';

/**
 * Move one layer earlier (-1) or later (+1) in the stack; list
 * order is merge order, so moving a layer later makes it win over
 * the layers it passes. Moves past either end are no-ops.
 */
export function moveIllustratorProfileLayer(
  layers: IllustratorProfileLayer[],
  id: string,
  direction: -1 | 1,
): IllustratorProfileLayer[] {
  const index = layers.findIndex((layer) => layer.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= layers.length) return layers;
  const next = [...layers];
  const [moved] = next.splice(index, 1);
  if (moved) next.splice(target, 0, moved);
  return next;
}
