import { syncArrays } from './appearance-stack-sync-arrays';
import type { Appearance } from './model';
import { repairedStackOrder } from './repaired-stack-order';

export function removeAppearanceRow(appearance: Appearance, rowId: string): Appearance {
  const order = repairedStackOrder(appearance).filter((id) => id !== rowId);
  return syncArrays(
    {
      ...appearance,
      items: appearance.items.filter((item) => item.id !== rowId),
      effects: (appearance.effects ?? []).filter((effect) => effect.id !== rowId),
    },
    order,
  );
}
