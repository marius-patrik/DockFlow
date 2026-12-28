import {
  resolveToolbarCustomisation,
  type ToolbarCustomisation,
} from './resolve-toolbar-customisation';

/**
 * Move one toolbar action earlier or later within the currently
 * contributed set. The stored order becomes the full visible order
 * after the move (hidden actions keep their hidden state and stay out
 * of it), so the result is exactly what the user sees. Moving past
 * either end clamps: the order is returned unchanged. Pure.
 */
export function moveToolbarAction(
  current: unknown,
  visibleActionIds: readonly string[],
  actionId: string,
  direction: -1 | 1,
): ToolbarCustomisation {
  const customisation = resolveToolbarCustomisation(current);
  const ids = [...new Set(visibleActionIds.filter(Boolean))];
  const from = ids.indexOf(actionId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return customisation;
  const order = [...ids];
  const [moved] = order.splice(from, 1);
  if (moved === undefined) return customisation;
  order.splice(to, 0, moved);
  return { order, hidden: customisation.hidden };
}
