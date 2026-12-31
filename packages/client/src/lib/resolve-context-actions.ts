import type { ToolbarAction } from '@/lib/toolbar';
import { type ContextTarget, providers } from './context-target';

/** Actions from every registered provider for this target, merged. */
export function resolveContextActions(target: ContextTarget): ToolbarAction[] {
  const actions: ToolbarAction[] = [];
  const seen = new Set<string>();
  for (const entry of providers.values()) {
    if (!entry.types.has(target.type)) continue;
    const provided = entry.provider(target);
    if (!provided) continue;
    for (const action of provided) {
      if (seen.has(action.id)) continue;
      seen.add(action.id);
      actions.push(action);
    }
  }
  return actions;
}
