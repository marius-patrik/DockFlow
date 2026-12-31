import { CONTEXT_GROUP_ORDER, type ContextActionGroup, type ToolbarAction } from './toolbar';

/**
 * Split context-menu contributions into top-level (primary) actions and
 * named submenu groups, so the right-click menu stays short no matter how
 * much a panel registers. If a panel marks nothing primary, its first
 * action (highest priority, then registration order) is promoted so the
 * most relevant action is always one click away.
 */
export function groupContextActions(
  items: ToolbarAction[],
  groupOrder?: string[],
): {
  primary: ToolbarAction[];
  groups: ContextActionGroup[];
} {
  const sorted = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (b.item.priority ?? 0) - (a.item.priority ?? 0) || a.index - b.index)
    .map(({ item }) => item);
  const primary = sorted.filter((item) => item.group === 'primary' || (item.priority ?? 0) >= 100);
  const rest = sorted.filter((item) => !primary.includes(item));
  if (primary.length === 0 && rest.length > 0) primary.push(rest.shift() as ToolbarAction);
  const byGroup = new Map<string, ToolbarAction[]>();
  for (const item of rest) {
    const name = item.group && item.group !== 'primary' ? item.group : 'Panel';
    const bucket = byGroup.get(name);
    if (bucket) bucket.push(item);
    else byGroup.set(name, [item]);
  }
  const groups = [...byGroup.entries()]
    .map(([name, groupItems]) => ({ name, items: groupItems }))
    .sort((a, b) => {
      // User groupOrder (context-menu customization) wins; canonical
      // order is the fallback for groups it doesn't mention.
      const rank = (name: string) => {
        const custom = groupOrder?.indexOf(name) ?? -1;
        if (custom !== -1) return custom;
        const index = CONTEXT_GROUP_ORDER.indexOf(name);
        return (groupOrder?.length ?? 0) + (index === -1 ? CONTEXT_GROUP_ORDER.length : index);
      };
      return rank(a.name) - rank(b.name) || a.name.localeCompare(b.name);
    });
  return { primary, groups };
}
