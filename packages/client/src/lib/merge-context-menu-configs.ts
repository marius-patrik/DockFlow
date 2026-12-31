import type { ContextMenuConfig, ContextMenuTargetConfig } from './context-menu-config';

/**
 * Merge two configs (theme-stack layering): `top` wins per target field;
 * custom actions merge by id, top wins. Used by profile layers.
 */
export function mergeContextMenuConfigs(
  base: ContextMenuConfig,
  top: ContextMenuConfig,
): ContextMenuConfig {
  const targets: Record<string, ContextMenuTargetConfig> = { ...base.targets };
  for (const [scope, entry] of Object.entries(top.targets)) {
    const existing = targets[scope] ?? {};
    targets[scope] = {
      hidden: entry.hidden ?? existing.hidden,
      order: entry.order ?? existing.order,
      labels: { ...existing.labels, ...entry.labels },
      groups: { ...existing.groups, ...entry.groups },
      groupOrder: entry.groupOrder ?? existing.groupOrder,
      groupLabels: { ...existing.groupLabels, ...entry.groupLabels },
      sections: entry.sections ?? existing.sections,
      // Top layer wins outright (an explicit [] re-shows profile-hidden
      // sections); union only applies between * and scope in one config.
      hiddenSections: entry.hiddenSections ?? existing.hiddenSections,
      rootSections: entry.rootSections ?? existing.rootSections,
    };
  }
  const byId = new Map(base.customActions.map((action) => [action.id, action]));
  for (const action of top.customActions) byId.set(action.id, action);
  return { version: 1, targets, customActions: [...byId.values()] };
}
