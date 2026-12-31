import type { ToolbarAction } from './toolbar';

/** Merge shell-global menu items with panel contributions; a contribution
 * whose id matches a global replaces it in place. */
export function mergeMenuItems(
  globals: ToolbarAction[],
  contributions: ToolbarAction[],
): ToolbarAction[] {
  const byId = new Map(contributions.map((item) => [item.id, item]));
  const merged = globals.map((item) => byId.get(item.id) ?? item);
  for (const item of contributions) {
    if (!globals.some((global) => global.id === item.id)) merged.push(item);
  }
  return merged;
}
