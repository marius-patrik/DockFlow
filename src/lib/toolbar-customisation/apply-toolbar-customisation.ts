import type { ToolbarCustomisation } from './resolve-toolbar-customisation';

/**
 * Apply the user's toolbar customisation to one action set: hidden
 * actions drop out, actions named in `order` come first in that
 * order, and everything else keeps registration order after them — so
 * a newly contributed action always appears, and ids for actions that
 * are not currently contributed are simply inert. Pure.
 */
export function applyToolbarCustomisation<T extends { id: string }>(
  actions: readonly T[],
  customisation: ToolbarCustomisation,
): T[] {
  const hidden = new Set(customisation.hidden);
  const rank = new Map(customisation.order.map((id, index) => [id, index]));
  return actions
    .filter((action) => !hidden.has(action.id))
    .map((action, index) => ({ action, index }))
    .sort((a, b) => {
      const rankA = rank.get(a.action.id);
      const rankB = rank.get(b.action.id);
      if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
      if (rankA !== undefined) return -1;
      if (rankB !== undefined) return 1;
      return a.index - b.index;
    })
    .map(({ action }) => action);
}
