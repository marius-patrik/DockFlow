import type { DocumentObject, ZOrderMove } from './arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

/** Reassign z-orders so `index` moves; returns new arrange per object. */
export function moveZOrder(objects: DocumentObject[], index: number, move: ZOrderMove) {
  const order = [...objects].sort(
    (a, b) => a.arrange.zOrder - b.arrange.zOrder || a.index - b.index,
  );
  const at = order.findIndex((object) => object.index === index);
  if (at < 0) return objects.map((object) => object.arrange);
  const [moved] = order.splice(at, 1);
  const target =
    move === 'front'
      ? order.length
      : move === 'back'
        ? 0
        : move === 'forward'
          ? Math.min(order.length, at + 1)
          : Math.max(0, at - 1);
  order.splice(target, 0, moved!);
  const zByIndex = new Map(order.map((object, position) => [object.index, position]));
  return objects.map((object) =>
    normalizeObjectArrange({ ...object.arrange, zOrder: zByIndex.get(object.index) ?? 0 }),
  );
}
