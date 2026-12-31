import type { VisualDiff } from './visual-regression';

/** Drift measurement for one surface: exact counts, no budget. */
export function visualReport(diff: VisualDiff): string {
  const pct = (diff.changedRatio * 100).toFixed(3);
  return `${diff.changedPixels}/${diff.totalPixels} pixels changed (${pct}%), max channel delta ${diff.maxChannelDelta}${diff.bounds ? `, bounds ${diff.bounds.x},${diff.bounds.y} ${diff.bounds.width}x${diff.bounds.height}` : ''}`;
}
