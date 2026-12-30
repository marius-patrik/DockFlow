import type { ContextMenuConfig } from './context-menu-config';
import { scopeConfig } from './context-menu-config-scope-config';

/** Preferred submenu order for a scope (undefined = canonical order). */
export function contextGroupOrder(scope: string, config: ContextMenuConfig): string[] | undefined {
  return scopeConfig(config, scope).groupOrder;
}
