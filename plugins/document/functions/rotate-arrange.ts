import type { ObjectArrange } from './arrange';
import { normalizeObjectArrange } from './normalize-object-arrange';

/** Rotate/flip helpers (presets + free angle share one path). */
export function rotateArrange(arrange: ObjectArrange, deltaDeg: number): ObjectArrange {
  return normalizeObjectArrange({ ...arrange, rotation: arrange.rotation + deltaDeg });
}
