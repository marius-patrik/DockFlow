import { arr } from './core-engine-arr';
import { rec } from './core-engine-rec';
import { str } from './core-engine-str';

/** Non-destructive evaluation order for one object (§7/§17). */
export function evaluationOrder(node: unknown): string[] {
  const n = rec(node);
  const appearance = rec(n.appearance);
  const items = arr(appearance.items);
  const effects = arr(n.effects).length ? arr(n.effects) : arr(appearance.effects);
  const order = ['geometry', 'live-effects:pre'];
  for (const item of items) {
    const kind = str(rec(item).kind) || 'fill';
    order.push(`appearance:${kind}`);
  }
  if (items.length === 0) order.push('appearance:fill', 'appearance:stroke');
  for (const effect of effects) {
    if (rec(effect).visible !== false) order.push(`effect:${str(rec(effect).kind) || 'unknown'}`);
  }
  order.push('opacity/blend', 'mask', 'composite');
  return order;
}
