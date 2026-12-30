import type { ContextMenuConfig } from './context-menu-config';
import { scopeConfig } from './context-menu-config-scope-config';

/** Submenu display label for a group under a scope (rename support). */
export function contextGroupLabel(group: string, scope: string, config: ContextMenuConfig): string {
  return scopeConfig(config, scope).groupLabels?.[group] ?? group;
}
