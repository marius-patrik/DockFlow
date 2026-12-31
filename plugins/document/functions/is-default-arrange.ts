import type { ObjectArrange } from './arrange';
import { defaultObjectArrange } from './default-object-arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

/** True when the state is the stock inline default (nothing to store). */
export function isDefaultArrange(arrange: ObjectArrange): boolean {
  return JSON.stringify(normalizeObjectArrange(arrange)) === JSON.stringify(defaultObjectArrange());
}
