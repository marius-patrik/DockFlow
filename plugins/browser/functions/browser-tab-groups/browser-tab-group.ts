/**
 * Named, coloured browser tab groups (PLAN row 77). A group is data:
 * id, name, colour, collapsed; membership is tabId -> groupId so a tab
 * is in at most one group and session restore rejoins by tab id.
 * Private tabs never join (enforced at assignment + persistence).
 */
export const BROWSER_TAB_GROUP_COLORS = [
  'grey',
  'blue',
  'red',
  'yellow',
  'green',
  'pink',
  'purple',
  'cyan',
  'orange',
] as const;
export type BrowserTabGroupColor = (typeof BROWSER_TAB_GROUP_COLORS)[number];

export interface BrowserTabGroup {
  id: string;
  name: string;
  color: BrowserTabGroupColor;
  collapsed: boolean;
}

export interface BrowserTabGroupsState {
  groups: BrowserTabGroup[];
  /** tabId -> groupId */
  assignments: Record<string, string>;
}

export const EMPTY_BROWSER_TAB_GROUPS: BrowserTabGroupsState = { groups: [], assignments: {} };

export function isBrowserTabGroupColor(value: unknown): value is BrowserTabGroupColor {
  return (
    typeof value === 'string' && (BROWSER_TAB_GROUP_COLORS as readonly string[]).includes(value)
  );
}
