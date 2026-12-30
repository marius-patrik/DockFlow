import { PUNCH_CARD_DAYS } from '@dockflow/lib/github-insights';

/** Punch-card rows are [day 0-6, hour 0-23, commits]. */
export function summarisePunchCard(rows: Array<[number, number, number]>) {
  const byDay = Array.from({ length: 7 }, () => 0);
  const byHour = Array.from({ length: 24 }, () => 0);
  let busiest: { day: number; hour: number; commits: number } | null = null;
  let total = 0;
  for (const [day, hour, commits] of rows) {
    if (day < 0 || day > 6 || hour < 0 || hour > 23 || commits < 0) continue;
    byDay[day] = (byDay[day] ?? 0) + commits;
    byHour[hour] = (byHour[hour] ?? 0) + commits;
    total += commits;
    if (!busiest || commits > busiest.commits) busiest = { day, hour, commits };
  }
  return {
    byDay,
    byHour,
    total,
    busiestDay: busiest ? PUNCH_CARD_DAYS[busiest.day] : null,
    busiestHour: busiest?.hour ?? null,
    busiestCommits: busiest?.commits ?? 0,
  };
}
