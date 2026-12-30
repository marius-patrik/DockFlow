import type { PatternInstance } from './patterns';
import { add } from './patterns-add';

/** Nested pattern: every inner instance repeated at every outer instance. */
export function composeInstances(
  outer: PatternInstance[],
  inner: PatternInstance[],
): PatternInstance[] {
  const composed: PatternInstance[] = [];
  for (const o of outer) {
    for (const i of inner) {
      composed.push({
        index: composed.length,
        translation: add(o.translation, i.translation),
        rotationAxis: i.rotationAxis ?? o.rotationAxis,
        rotationAngleDeg: o.rotationAngleDeg + i.rotationAngleDeg,
        suppressed: o.suppressed || i.suppressed,
      });
    }
  }
  return composed.slice(0, 1000);
}
