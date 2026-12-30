import {
  type BrowserTabGroupColor,
  type BrowserTabGroupsState,
  isBrowserTabGroupColor,
} from '@dockflow/plugin-browser/functions/browser-tab-groups/browser-tab-group';

/**
 * Create a group by name (or return the existing same-named group,
 * case-insensitive) and assign `tabId` to it. Colour: explicit, else the
 * configured default, else blue. Empty names refuse loudly.
 */
export function upsertBrowserTabGroup(
  state: BrowserTabGroupsState,
  input: { name: string; tabId: string; color?: string; id?: string },
): BrowserTabGroupsState {
  const name = input.name.trim();
  if (!name) throw new Error('Tab group name is empty');
  const existing = state.groups.find((group) => group.name.toLowerCase() === name.toLowerCase());
  const color: BrowserTabGroupColor = isBrowserTabGroupColor(input.color) ? input.color : 'blue';
  const group = existing ?? {
    id: input.id ?? `group-${Math.random().toString(36).slice(2, 10)}`,
    name,
    color,
    collapsed: false,
  };
  return {
    groups: existing ? state.groups : [...state.groups, group],
    assignments: { ...state.assignments, [input.tabId]: group.id },
  };
}
