import { clampScale } from './clamp-scale';
import { type GuideDef, newId } from './model';
import type { ViewState } from './view-system';
import { finite } from './view-system-finite';

/** Guide dropped from a ruler: screen position -> document guide. */
export function guideFromRuler(
  axis: 'horizontal' | 'vertical',
  screenPosition: number,
  view: ViewState,
): GuideDef {
  const scale = clampScale(view.scale);
  const position =
    axis === 'vertical'
      ? (finite(screenPosition, 0) - view.offsetX) / scale
      : (finite(screenPosition, 0) - view.offsetY) / scale;
  return { id: newId('guide'), orientation: axis, position };
}
