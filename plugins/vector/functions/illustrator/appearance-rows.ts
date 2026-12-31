import type { AppearanceRow } from './appearance-stack';
import { EFFECT_LABELS } from './effect-catalog';
import type { Appearance } from './model';
import { repairedStackOrder } from './repaired-stack-order';

export function appearanceRows(appearance: Appearance): AppearanceRow[] {
  const rows: AppearanceRow[] = [];
  for (const id of repairedStackOrder(appearance)) {
    const item = appearance.items.find((entry) => entry.id === id);
    if (item) {
      rows.push({
        type: 'item',
        id,
        label:
          item.kind === 'stroke'
            ? `Stroke ${item.stroke?.weight ?? 1.5}pt · ${item.paint.type}`
            : `Fill · ${item.paint.type}`,
        visible: item.visible,
      });
      continue;
    }
    const effect = (appearance.effects ?? []).find((entry) => entry.id === id);
    if (effect) {
      rows.push({
        type: 'effect',
        id,
        label: `fx · ${EFFECT_LABELS[effect.kind]}`,
        visible: effect.visible,
      });
    }
  }
  rows.push({
    type: 'opacity',
    id: 'opacity',
    label: `Opacity ${Math.round(appearance.opacity * 100)}%`,
    visible: true,
  });
  return rows;
}
