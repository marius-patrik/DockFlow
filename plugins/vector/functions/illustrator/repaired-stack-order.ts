import type { Appearance } from './model';

/** Repaired unified order: known ids once, missing rows appended. */
export function repairedStackOrder(appearance: Appearance): string[] {
  const known = new Set([
    ...appearance.items.map((item) => item.id),
    ...(appearance.effects ?? []).map((effect) => effect.id),
  ]);
  const order: string[] = [];
  for (const id of appearance.stackOrder ?? []) {
    if (known.has(id) && !order.includes(id)) order.push(id);
  }
  for (const item of appearance.items) if (!order.includes(item.id)) order.push(item.id);
  for (const effect of appearance.effects ?? []) {
    if (!order.includes(effect.id)) order.push(effect.id);
  }
  return order;
}
