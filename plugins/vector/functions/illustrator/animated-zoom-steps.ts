import type { ViewState } from './view-system';
import { clamp } from './view-system-clamp';

/** Intermediate views for animated zoom (ease-out cubic). */
export function animatedZoomSteps(from: ViewState, to: ViewState, steps = 8): ViewState[] {
  const count = Math.round(clamp(steps, 1, 60));
  const out: ViewState[] = [];
  for (let i = 1; i <= count; i++) {
    const t = 1 - (1 - i / count) ** 3;
    out.push({
      scale: from.scale + (to.scale - from.scale) * t,
      offsetX: from.offsetX + (to.offsetX - from.offsetX) * t,
      offsetY: from.offsetY + (to.offsetY - from.offsetY) * t,
    });
  }
  return out;
}
