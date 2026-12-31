import type { TrafficPoint } from '@dockflow/lib/github-insights';

export function summariseTraffic(points: TrafficPoint[]) {
  const sorted = [...points].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const count = sorted.reduce((sum, point) => sum + point.count, 0);
  const uniques = sorted.reduce((sum, point) => sum + point.uniques, 0);
  const peak = sorted.reduce<TrafficPoint | null>(
    (best, point) => (!best || point.count > best.count ? point : best),
    null,
  );
  return {
    points: sorted,
    count,
    uniques,
    peakTimestamp: peak?.timestamp ?? null,
    peakCount: peak?.count ?? 0,
  };
}
