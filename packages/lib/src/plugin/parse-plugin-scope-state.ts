import type { PluginScopeState } from './enable-state-types';
import { isPluginId } from './is-plugin-id';

/**
 * Read persisted scope state (jsonb) into the model. Entries that
 * are not well-formed plugin ids, non-boolean overrides and
 * duplicate order placements are dropped; every well-formed entry
 * is kept, including ids whose folder is currently absent, so a
 * re-added plugin restores its stored choice. Anything that is not
 * an object reads as the empty state.
 */
export function parsePluginScopeState(value: unknown): PluginScopeState {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return { enabled: {}, order: [] };
  }
  const record = value as Record<string, unknown>;
  const enabled: Record<string, boolean> = {};
  if (
    record.enabled !== null &&
    typeof record.enabled === 'object' &&
    !Array.isArray(record.enabled)
  ) {
    for (const [id, choice] of Object.entries(record.enabled as Record<string, unknown>)) {
      if (isPluginId(id) && typeof choice === 'boolean') enabled[id] = choice;
    }
  }
  const order: string[] = [];
  if (Array.isArray(record.order)) {
    for (const id of record.order) {
      if (isPluginId(id) && !order.includes(id)) order.push(id);
    }
  }
  return { enabled, order };
}
