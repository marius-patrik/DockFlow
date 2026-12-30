import type {
  BrowserTabGroup,
  BrowserTabGroupsState,
} from '@dockflow/plugin-browser/functions/browser-tab-groups/browser-tab-group';

export interface GroupedBrowserTabs<T extends { id: string }> {
  group: BrowserTabGroup;
  tabs: T[];
}

/** Project tabs into their groups (group order preserved, empty groups kept). */
export function groupBrowserTabs<T extends { id: string }>(
  state: BrowserTabGroupsState,
  tabs: readonly T[],
): { grouped: GroupedBrowserTabs<T>[]; ungrouped: T[] } {
  const grouped = state.groups.map((group) => ({
    group,
    tabs: tabs.filter((tab) => state.assignments[tab.id] === group.id),
  }));
  const ungrouped = tabs.filter((tab) => !(tab.id in state.assignments));
  return { grouped, ungrouped };
}
