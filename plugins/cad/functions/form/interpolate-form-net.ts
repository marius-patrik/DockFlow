import { clampInt } from './clamp-int';
import type { FormNet } from './form-types';
import { subdivideFormNet } from './subdivide-form-net';

/** Smooth display / interpolated surface through the control points. */
export function interpolateFormNet(net: FormNet, levels = 1): FormNet {
  let current = net;
  const count = clampInt(levels, 1, 0, 3);
  for (let i = 0; i < count; i++) current = subdivideFormNet(current);
  return current;
}
