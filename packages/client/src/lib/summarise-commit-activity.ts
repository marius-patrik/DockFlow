import type { CommitActivityWeek } from '@dockflow/lib/github-insights';

export function summariseCommitActivity(weeks: CommitActivityWeek[]) {
  const sorted = [...weeks].sort((a, b) => a.weekStart - b.weekStart);
  const total = sorted.reduce((sum, week) => sum + week.total, 0);
  const busiest = sorted.reduce<CommitActivityWeek | null>(
    (best, week) => (!best || week.total > best.total ? week : best),
    null,
  );
  const lastWeek = sorted[sorted.length - 1] ?? null;
  const lastFourWeeks = sorted.slice(-4).reduce((sum, week) => sum + week.total, 0);
  const activeWeeks = sorted.filter((week) => week.total > 0).length;
  return {
    weeks: sorted,
    total,
    busiestWeekStart: busiest?.weekStart ?? null,
    busiestWeekTotal: busiest?.total ?? 0,
    lastWeekTotal: lastWeek?.total ?? 0,
    lastFourWeeksTotal: lastFourWeeks,
    activeWeeks,
    averagePerActiveWeek: activeWeeks ? Math.round((total / activeWeeks) * 10) / 10 : 0,
  };
}
