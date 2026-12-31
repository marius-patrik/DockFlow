import { clamp } from './clamp';
import { defaultDrawingOptions } from './default-drawing-options';
import type { DrawingOptions } from './drawing-types';
import { normalizeDrawingOptions } from './normalize-drawing-options';
import type { StylusSample } from './stylus-types';

/** Stylus nib radius factor from pressure/tilt/rotation input. */
export function stylusNibFactor(
  options: Partial<DrawingOptions>,
  sample: StylusSample = {},
): number {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const pressure = clamp(sample.pressure ?? 0.5, 0, 1);
  const pressureFactor = 1 - (opts.pressureVariation / 100) * (1 - pressure);
  const tilt = Math.hypot(sample.tiltX ?? 0, sample.tiltY ?? 0);
  const tiltFactor = 1 + clamp(tilt, 0, 90) / 180;
  return Math.max(0.05, pressureFactor * tiltFactor);
}
