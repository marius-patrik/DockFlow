import { defaultFreeform } from './default-freeform';
import { withFreeform } from './gradients-with-freeform';
import type { GradientPaint } from './model';

export function deleteFreeformLine(paint: GradientPaint, lineId: string): GradientPaint {
  const ff = defaultFreeform(paint);
  return withFreeform(paint, { ...ff, lines: ff.lines.filter((l) => l.id !== lineId) });
}
