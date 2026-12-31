import type { ContextMenuConfig, ContextMenuTargetConfig } from './context-menu-config';
import { unionLists } from './context-menu-config-union-lists';

export function scopeConfig(config: ContextMenuConfig, scope: string): ContextMenuTargetConfig {
  const global = config.targets['*'] ?? {};
  const own = scope === '*' ? {} : (config.targets[scope] ?? {});
  return {
    hidden: [...(global.hidden ?? []), ...(own.hidden ?? [])],
    order: own.order ?? global.order,
    labels: { ...global.labels, ...own.labels },
    groups: { ...global.groups, ...own.groups },
    groupOrder: own.groupOrder ?? global.groupOrder,
    groupLabels: { ...global.groupLabels, ...own.groupLabels },
    sections: own.sections ?? global.sections,
    hiddenSections: unionLists(global.hiddenSections, own.hiddenSections),
    rootSections: unionLists(global.rootSections, own.rootSections),
  };
}
