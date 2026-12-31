import type { ToolbarAction } from '@/lib/toolbar';
import type { ContextMenuConfig } from './context-menu-config';
import { scopeConfig } from './context-menu-config-scope-config';

/**
 * Apply customization to a hook-provided action list for one scope:
 * drop hidden, rename, regroup, reorder (listed ids first, in listed
 * order; the rest keep hook order). Submenus are customized recursively
 * under the same scope.
 */
export function customizeContextActions(
  actions: ToolbarAction[],
  scope: string,
  config: ContextMenuConfig,
): ToolbarAction[] {
  const own = scopeConfig(config, scope);
  const hidden = new Set(own.hidden ?? []);
  const customized = actions
    .filter((action) => !hidden.has(action.id))
    .map((action) => ({
      ...action,
      label: own.labels?.[action.id] ?? action.label,
      group: own.groups?.[action.id] ?? action.group,
      submenu: action.submenu ? customizeContextActions(action.submenu, scope, config) : undefined,
    }))
    .filter((action) => !action.submenu || action.submenu.length > 0);
  if (!own.order || own.order.length === 0) return customized;
  const rank = new Map(own.order.map((id, index) => [id, index]));
  return customized
    .map((action, index) => ({ action, index }))
    .sort(
      (a, b) =>
        (rank.get(a.action.id) ?? Number.MAX_SAFE_INTEGER) -
          (rank.get(b.action.id) ?? Number.MAX_SAFE_INTEGER) || a.index - b.index,
    )
    .map(({ action }) => action);
}
