import type { ToolbarAction } from '@/lib/toolbar';

/**
 * Merge focused actions ahead of panel actions: focused ids win, and the
 * first surviving panel action carries the separator between the layers.
 */
export function mergeFocusedActions(
  focused: ToolbarAction[],
  panel: ToolbarAction[],
): ToolbarAction[] {
  if (focused.length === 0) return panel;
  const focusedIds = new Set(focused.map((action) => action.id));
  const rest = panel.filter((action) => !focusedIds.has(action.id));
  if (rest.length === 0) return focused;
  const [first, ...others] = rest;
  return [...focused, { ...first!, separatorBefore: true }, ...others];
}
