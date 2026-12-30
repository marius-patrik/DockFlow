import type { Slide } from '../slide-model';
import { animationPane } from './animation-pane';
import { clickStepCount } from './click-step-count';

/** Total estimated playback time of click group / whole slide. */
export function animationTimingSummary(slide: Slide): {
  clickSteps: number;
  effectCount: number;
  totalMs: number;
} {
  const rows = animationPane(slide);
  let total = 0;
  let cursor = 0;
  for (const row of rows) {
    const dur = row.entry.durationMs * (row.entry.repeatCount > 0 ? row.entry.repeatCount + 1 : 1);
    if (row.entry.start === 'on-click') cursor = total;
    const startAt = row.entry.start === 'with-previous' ? cursor : total;
    total = Math.max(total, startAt + row.entry.delayMs + dur);
    cursor = startAt + row.entry.delayMs;
  }
  return { clickSteps: clickStepCount(slide), effectCount: rows.length, totalMs: total };
}
