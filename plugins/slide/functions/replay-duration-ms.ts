import type { SlideShape } from './slide-model';
import { isInk } from './is-ink';

/** Ink Replay timeline: total duration and the points visible at a time. */
export function replayDurationMs(shapes: SlideShape[]): number {
  return shapes.filter(isInk).reduce((max, s) => Math.max(max, ...s.inkPoints.map((p) => p.t)), 0);
}
