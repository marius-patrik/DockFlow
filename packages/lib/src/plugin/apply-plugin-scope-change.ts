import type { PluginScopeChange, PluginScopeState } from './enable-state-types';
import { isPluginId } from './is-plugin-id';

/**
 * Apply one edit to a scope state, returning the next state; the
 * input is never mutated. Malformed ids throw — the API validates
 * before calling, and a bad id reaching here is a caller bug, not
 * user data to silently drop. `set-enabled` with `enabled: null`
 * clears the override so the scope inherits again. `set-order`
 * replaces the scope's placement wholesale (the caller sends the
 * full list it wants, as a drag reorder produces); ids absent from
 * the folder may be placed and stay stored for their return.
 * `move` is the single-plugin form: it repositions (or first
 * places) one id at a clamped index and leaves every other
 * placement, including absent-folder ids, exactly where it was.
 */
export function applyPluginScopeChange(
  state: PluginScopeState,
  change: PluginScopeChange,
): PluginScopeState {
  switch (change.type) {
    case 'reset':
      return { enabled: {}, order: [] };
    case 'set-enabled': {
      if (!isPluginId(change.pluginId)) {
        throw new Error(
          `applyPluginScopeChange: invalid plugin id ${JSON.stringify(change.pluginId)}`,
        );
      }
      const enabled = { ...state.enabled };
      if (change.enabled === null) delete enabled[change.pluginId];
      else enabled[change.pluginId] = change.enabled;
      return { enabled, order: [...state.order] };
    }
    case 'set-order': {
      const order: string[] = [];
      for (const id of change.order) {
        if (!isPluginId(id)) {
          throw new Error(`applyPluginScopeChange: invalid plugin id ${JSON.stringify(id)}`);
        }
        if (!order.includes(id)) order.push(id);
      }
      return { enabled: { ...state.enabled }, order };
    }
    case 'move': {
      if (!isPluginId(change.pluginId)) {
        throw new Error(
          `applyPluginScopeChange: invalid plugin id ${JSON.stringify(change.pluginId)}`,
        );
      }
      if (!Number.isInteger(change.toIndex)) {
        throw new Error(
          `applyPluginScopeChange: move toIndex must be an integer, got ${change.toIndex}`,
        );
      }
      const order = state.order.filter((id) => id !== change.pluginId);
      const toIndex = Math.min(Math.max(change.toIndex, 0), order.length);
      order.splice(toIndex, 0, change.pluginId);
      return { enabled: { ...state.enabled }, order };
    }
  }
}
