import { easingValue } from './easing-value';
import type { CadAnimationAction } from './render-types';

/** 0 before the action, eased 0..1 during, 1 after. */
export function actionProgress(action: CadAnimationAction, timeSec: number): number {
  if (action.durationSec <= 0) return timeSec >= action.startSec ? 1 : 0;
  return easingValue(action.easing, (timeSec - action.startSec) / action.durationSec);
}
