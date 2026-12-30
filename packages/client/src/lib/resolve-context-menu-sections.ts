import type { ContextMenuConfig } from './context-menu-config';
import { scopeConfig } from './context-menu-config-scope-config';

/**
 * Resolve the section layout for one scope: canonical order reordered by
 * the config's `sections`, minus `hiddenSections`, each flagged root vs
 * submenu. Clipboard is invariant (2026-12-28): always present,
 * always at root, in every profile — config cannot hide or demote it.
 */
export function resolveContextMenuSections(
  scope: string,
  config: ContextMenuConfig,
  canonical: readonly string[],
): { id: string; root: boolean }[] {
  const own = scopeConfig(config, scope);
  const hidden = new Set((own.hiddenSections ?? []).filter((id) => id !== 'clipboard'));
  const root = new Set([...(own.rootSections ?? []), 'clipboard']);
  const listed = (own.sections ?? []).filter((id) => canonical.includes(id));
  const ordered = [...listed, ...canonical.filter((id) => !listed.includes(id))];
  return ordered.filter((id) => !hidden.has(id)).map((id) => ({ id, root: root.has(id) }));
}
