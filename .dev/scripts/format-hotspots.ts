import type { Hotspot } from './hotspot-rank';

export function formatHotspots(hotspots: Hotspot[], days: number): string {
  const rows = hotspots.map(
    (h, i) =>
      `${String(i + 1).padStart(3)} ${h.score.toFixed(1).padStart(7)}  ` +
      `${h.churn.commits} commits, ${h.churn.changedLines} lines changed, ` +
      `${h.lines} lines, ${h.branches} branches, ` +
      `${h.testReferenced ? 'test-referenced' : 'NO test reference'}  ${h.path}`,
  );
  return [`hotspots (last ${days} days, churn x complexity x coverage gap):`, ...rows].join('\n');
}
