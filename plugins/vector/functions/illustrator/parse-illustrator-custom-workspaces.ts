import { parseIllustratorShortcuts } from './parse-illustrator-shortcuts';
import type { CustomWorkspace } from './workspace';

/** Junk-tolerant custom workspace list: entries need an id + label. */
export function parseIllustratorCustomWorkspaces(value: unknown): CustomWorkspace[] {
  if (!Array.isArray(value)) return [];
  const workspaces: CustomWorkspace[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.id !== 'string' || !record.id) continue;
    if (typeof record.label !== 'string' || !record.label) continue;
    workspaces.push({
      id: record.id,
      label: record.label,
      sidebarTabs: Array.isArray(record.sidebarTabs)
        ? record.sidebarTabs.filter((tab): tab is string => typeof tab === 'string')
        : [],
      tools: record.tools === 'advanced' ? 'advanced' : 'basic',
      toolbarColumns: record.toolbarColumns === 2 ? 2 : 1,
      touch: record.touch === true,
      custom: true,
      shortcuts: parseIllustratorShortcuts(record.shortcuts),
      customToolbar: Array.isArray(record.customToolbar)
        ? record.customToolbar.filter((tool): tool is string => typeof tool === 'string')
        : [],
    });
  }
  return workspaces;
}
