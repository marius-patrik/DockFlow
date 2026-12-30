import type { BrowserTabGroupsState } from '@dockflow/plugin-browser/functions/browser-tab-groups/browser-tab-group';

/** Assign a tab to a group, or unassign with `groupId: null`. Unknown groups refuse. */
export function assignBrowserTabGroup(
  state: BrowserTabGroupsState,
  tabId: string,
  groupId: string | null,
): BrowserTabGroupsState {
  const assignments = { ...state.assignments };
  if (groupId === null) {
    delete assignments[tabId];
    return { ...state, assignments };
  }
  if (!state.groups.some((group) => group.id === groupId)) {
    throw new Error(`Unknown tab group "${groupId}"`);
  }
  assignments[tabId] = groupId;
  return { ...state, assignments };
}
