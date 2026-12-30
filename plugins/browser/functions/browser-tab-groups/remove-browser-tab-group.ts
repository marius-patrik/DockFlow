import type { BrowserTabGroupsState } from '@dockflow/plugin-browser/functions/browser-tab-groups/browser-tab-group';

/** Delete a group; its tabs become ungrouped (tabs themselves stay open). */
export function removeBrowserTabGroup(
  state: BrowserTabGroupsState,
  groupId: string,
): BrowserTabGroupsState {
  const assignments: Record<string, string> = {};
  for (const [tabId, assigned] of Object.entries(state.assignments)) {
    if (assigned !== groupId) assignments[tabId] = assigned;
  }
  return { groups: state.groups.filter((group) => group.id !== groupId), assignments };
}
