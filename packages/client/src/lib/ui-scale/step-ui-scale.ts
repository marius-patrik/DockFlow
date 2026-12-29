import { resolveUiScale, UI_SCALE_STEPS } from './resolve-ui-scale';

/** Next zoom step in `direction` (+1/-1); ends of the range stick. */
export function stepUiScale(current: unknown, direction: 1 | -1): number {
  const scale = resolveUiScale(current);
  if (direction > 0) {
    return UI_SCALE_STEPS.find((step) => step > scale) ?? scale;
  }
  return [...UI_SCALE_STEPS].reverse().find((step) => step < scale) ?? scale;
}
