import type { Appearance } from './model';

/** Keep items/effects relative order in sync with the unified order. */
export function syncArrays(appearance: Appearance, order: string[]): Appearance {
  const rank = new Map(order.map((id, index) => [id, index]));
  const byRank = (a: { id: string }, b: { id: string }) =>
    (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0);
  return {
    ...appearance,
    stackOrder: order,
    items: [...appearance.items].sort(byRank),
    effects: appearance.effects ? [...appearance.effects].sort(byRank) : undefined,
  };
}
