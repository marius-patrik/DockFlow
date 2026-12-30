import type { Slide } from '../slide-model';
import { animationPane } from './animation-pane';

export function clickStepCount(slide: Slide): number {
  return animationPane(slide).reduce((max, r) => Math.max(max, r.clickGroup), 0);
}
