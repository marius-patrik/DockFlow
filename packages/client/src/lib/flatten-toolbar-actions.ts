import type { FlatToolbarAction, MergedContributions, ToolbarAction } from './toolbar';

/** Leaf actions of a contribution set, for palette / context menu search. */
export function flattenToolbarActions(contributions: MergedContributions): FlatToolbarAction[] {
  const leaves: FlatToolbarAction[] = [];
  const seen = new Set<string>();
  const walk = (items: ToolbarAction[], path: string[]) => {
    for (const item of items) {
      if (item.submenu && item.submenu.length > 0) {
        walk(item.submenu, [...path, item.label]);
      } else if (item.onSelect && !seen.has(item.id)) {
        seen.add(item.id);
        leaves.push({ action: item, path });
      }
    }
  };
  walk(contributions.menus.file, []);
  walk(contributions.menus.edit, []);
  walk(contributions.menus.view, []);
  if (contributions.menus.panel) walk(contributions.menus.panel.items, []);
  walk(contributions.actions, []);
  walk(contributions.context, []);
  return leaves;
}
