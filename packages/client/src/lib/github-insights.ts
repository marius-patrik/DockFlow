/**
 * Pure GitHub insights + packages logic (parity slice 13,
 * .agents/notes/requirements/github.md §3 Insights / §8 Packages; contract
 * .agents/notes/plans/github-client.md). Statistics endpoints return weekly
 * series; these helpers summarise them for the panel and are
 * unit-tested without credentials. Server fetching lives in
 * packages/server/src/github-insights.ts.
 */

export const PACKAGE_TYPES = ['npm', 'maven', 'rubygems', 'docker', 'nuget', 'container'] as const;
export type GitHubPackageType = (typeof PACKAGE_TYPES)[number];

export interface CommitActivityWeek {
  weekStart: number; // unix seconds
  total: number;
  days: number[]; // Sunday..Saturday
}

export interface CodeFrequencyWeek {
  weekStart: number;
  additions: number;
  deletions: number; // negative from the API, normalised positive here
}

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

export function summariseParticipation(all: number[], owner: number[]) {
  const totalAll = all.reduce((sum, value) => sum + value, 0);
  const totalOwner = owner.reduce((sum, value) => sum + value, 0);
  return {
    weeks: all.map((value, index) => ({ all: value, owner: owner[index] ?? 0 })),
    totalAll,
    totalOwner,
    ownerSharePercent: totalAll ? Math.round((totalOwner / totalAll) * 1000) / 10 : 0,
  };
}

export const PUNCH_CARD_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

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

export interface TrafficPoint {
  timestamp: string;
  count: number;
  uniques: number;
}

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

/** Normalise values to 0..1 bar heights; all-zero input stays zero. */
export function barHeights(values: number[]): number[] {
  const max = Math.max(0, ...values);
  if (!max) return values.map(() => 0);
  return values.map((value) => Math.max(0, value) / max);
}

export interface PackageSummaryLike {
  name: string;
  packageType: string;
  visibility: string;
  repository: string | null;
  updatedAt: string | null;
}

export function filterPackages<T extends PackageSummaryLike>(
  packages: T[],
  options: { query?: string; packageType?: string; repository?: string | null },
): T[] {
  const needle = (options.query ?? '').trim().toLowerCase();
  return packages
    .filter((pkg) => !options.packageType || pkg.packageType === options.packageType)
    .filter((pkg) => !options.repository || pkg.repository === options.repository)
    .filter(
      (pkg) =>
        !needle ||
        pkg.name.toLowerCase().includes(needle) ||
        (pkg.repository ?? '').toLowerCase().includes(needle),
    )
    .sort(
      (a, b) =>
        (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || a.name.localeCompare(b.name),
    );
}

export function summarisePackages(packages: PackageSummaryLike[]) {
  const byType: Record<string, number> = {};
  let publicCount = 0;
  for (const pkg of packages) {
    byType[pkg.packageType] = (byType[pkg.packageType] ?? 0) + 1;
    if (pkg.visibility === 'public') publicCount += 1;
  }
  return {
    total: packages.length,
    byType,
    publicCount,
    privateCount: packages.length - publicCount,
  };
}
