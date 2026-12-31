import type { ObjectArrange } from './arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

export function flipArrange(arrange: ObjectArrange, axis: 'horizontal' | 'vertical') {
  return normalizeObjectArrange({
    ...arrange,
    flipH: axis === 'horizontal' ? !arrange.flipH : arrange.flipH,
    flipV: axis === 'vertical' ? !arrange.flipV : arrange.flipV,
  });
}
