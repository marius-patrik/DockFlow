import { parseStackingOrder } from './parse-stacking-order';
import type { StackingOp } from './stacking-order';

/** Apply one stacking operation; returns a new order (input untouched). */
export function applyStackingOp(order: string[], key: string, op: StackingOp): string[] {
  const next = parseStackingOrder(order);
  const index = next.indexOf(key);
  if (index === -1) {
    // A window the order has never seen: raising puts it on top,
    // lowering puts it at the bottom.
    return op === 'raise' || op === 'front' ? [...next, key] : [key, ...next];
  }
  next.splice(index, 1);
  switch (op) {
    case 'front':
      next.push(key);
      break;
    case 'back':
      next.unshift(key);
      break;
    case 'raise':
      next.splice(Math.min(index + 1, next.length), 0, key);
      break;
    case 'lower':
      next.splice(Math.max(index - 1, 0), 0, key);
      break;
  }
  return next;
}
