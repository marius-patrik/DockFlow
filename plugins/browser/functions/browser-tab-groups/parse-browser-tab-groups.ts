import {
  type BrowserTabGroupsState,
  EMPTY_BROWSER_TAB_GROUPS,
  isBrowserTabGroupColor,
} from '@dockflow/plugin-browser/functions/browser-tab-groups/browser-tab-group';

/** Parse persisted tab groups; malformed entries drop, valid ones keep. */
export function parseBrowserTabGroups(raw: string | null): BrowserTabGroupsState {
  if (!raw) return EMPTY_BROWSER_TAB_GROUPS;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return EMPTY_BROWSER_TAB_GROUPS;
    const record = parsed as Record<string, unknown>;
    const groups = (Array.isArray(record.groups) ? record.groups : [])
      .filter(
        (group): group is BrowserTabGroupsState['groups'][number] =>
          Boolean(group) &&
          typeof group === 'object' &&
          typeof (group as { id?: unknown }).id === 'string' &&
          typeof (group as { name?: unknown }).name === 'string' &&
          isBrowserTabGroupColor((group as { color?: unknown }).color),
      )
      .map((group) => ({ ...group, collapsed: Boolean(group.collapsed) }));
    const ids = new Set(groups.map((group) => group.id));
    const assignments: Record<string, string> = {};
    if (record.assignments && typeof record.assignments === 'object') {
      for (const [tabId, groupId] of Object.entries(
        record.assignments as Record<string, unknown>,
      )) {
        if (typeof groupId === 'string' && ids.has(groupId)) assignments[tabId] = groupId;
      }
    }
    return { groups, assignments };
  } catch {
    return EMPTY_BROWSER_TAB_GROUPS;
  }
}
