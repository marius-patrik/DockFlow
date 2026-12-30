import type { CodeFrequencyWeek } from '@dockflow/lib/github-insights';

export function summariseCodeFrequency(weeks: CodeFrequencyWeek[]) {
  const sorted = [...weeks]
    .map((week) => ({ ...week, deletions: Math.abs(week.deletions) }))
    .sort((a, b) => a.weekStart - b.weekStart);
  const additions = sorted.reduce((sum, week) => sum + week.additions, 0);
  const deletions = sorted.reduce((sum, week) => sum + week.deletions, 0);
  const peak = sorted.reduce<CodeFrequencyWeek | null>(
    (best, week) =>
      !best || week.additions + week.deletions > best.additions + best.deletions ? week : best,
    null,
  );
  return {
    weeks: sorted,
    additions,
    deletions,
    net: additions - deletions,
    peakWeekStart: peak?.weekStart ?? null,
    peakChurn: peak ? peak.additions + peak.deletions : 0,
  };
}
