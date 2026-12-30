import { describe, expect, test } from 'bun:test';
import { barHeights } from '../../../packages/client/src/lib/bar-heights';
import { filterPackages } from '../../../packages/client/src/lib/filter-packages';
import { summariseCodeFrequency } from '../../../packages/client/src/lib/summarise-code-frequency';
import { summariseCommitActivity } from '../../../packages/client/src/lib/summarise-commit-activity';
import { summarisePackages } from '../../../packages/client/src/lib/summarise-packages';
import { summariseParticipation } from '../../../packages/client/src/lib/summarise-participation';
import { summarisePunchCard } from '../../../packages/client/src/lib/summarise-punch-card';
import { summariseTraffic } from '../../../packages/client/src/lib/summarise-traffic';

describe('commit activity', () => {
  test('totals, busiest and recent windows, unsorted input', () => {
    const summary = summariseCommitActivity([
      { weekStart: 300, total: 5, days: [0, 1, 1, 1, 1, 1, 0] },
      { weekStart: 100, total: 0, days: [0, 0, 0, 0, 0, 0, 0] },
      { weekStart: 200, total: 12, days: [2, 2, 2, 2, 2, 2, 0] },
    ]);
    expect(summary.weeks.map((week) => week.weekStart)).toEqual([100, 200, 300]);
    expect(summary.total).toBe(17);
    expect(summary.busiestWeekStart).toBe(200);
    expect(summary.lastWeekTotal).toBe(5);
    expect(summary.activeWeeks).toBe(2);
    expect(summary.averagePerActiveWeek).toBe(8.5);
  });
  test('empty series is zeroed, not NaN', () => {
    const summary = summariseCommitActivity([]);
    expect(summary.total).toBe(0);
    expect(summary.busiestWeekStart).toBeNull();
    expect(summary.averagePerActiveWeek).toBe(0);
  });
});

describe('code frequency', () => {
  test('deletions normalised positive, net and peak churn', () => {
    const summary = summariseCodeFrequency([
      { weekStart: 100, additions: 100, deletions: -40 },
      { weekStart: 200, additions: 10, deletions: -90 },
    ]);
    expect(summary.additions).toBe(110);
    expect(summary.deletions).toBe(130);
    expect(summary.net).toBe(-20);
    expect(summary.peakWeekStart).toBe(100);
    expect(summary.peakChurn).toBe(140);
  });
});

describe('participation + punch card + traffic', () => {
  test('owner share', () => {
    const summary = summariseParticipation([10, 10], [5, 15]);
    expect(summary.totalAll).toBe(20);
    expect(summary.ownerSharePercent).toBe(100);
    expect(summariseParticipation([], []).ownerSharePercent).toBe(0);
  });
  test('punch card busiest slot, junk rows ignored', () => {
    const summary = summarisePunchCard([
      [1, 9, 3],
      [1, 10, 7],
      [9, 10, 99],
      [2, 25, 99],
    ]);
    expect(summary.total).toBe(10);
    expect(summary.busiestDay).toBe('Monday');
    expect(summary.busiestHour).toBe(10);
    expect(summary.byDay[1]).toBe(10);
  });
  test('traffic totals and peak', () => {
    const summary = summariseTraffic([
      { timestamp: '2026-12-02T00:00:00Z', count: 4, uniques: 2 },
      { timestamp: '2026-12-01T00:00:00Z', count: 9, uniques: 5 },
    ]);
    expect(summary.count).toBe(13);
    expect(summary.uniques).toBe(7);
    expect(summary.peakCount).toBe(9);
    expect(summary.points[0]?.timestamp).toContain('12-01');
  });
  test('bar heights normalise and survive zeros', () => {
    expect(barHeights([0, 5, 10])).toEqual([0, 0.5, 1]);
    expect(barHeights([0, 0])).toEqual([0, 0]);
    expect(barHeights([])).toEqual([]);
  });
});

describe('packages', () => {
  const packages = [
    {
      name: 'app',
      packageType: 'container',
      visibility: 'public',
      repository: 'acme/app',
      updatedAt: '2026-12-01',
    },
    {
      name: 'lib',
      packageType: 'npm',
      visibility: 'private',
      repository: 'acme/lib',
      updatedAt: '2026-12-03',
    },
    {
      name: 'tool',
      packageType: 'npm',
      visibility: 'public',
      repository: null,
      updatedAt: '2026-12-02',
    },
  ];
  test('filter by type, repository and query; newest first', () => {
    expect(filterPackages(packages, { packageType: 'npm' }).map((pkg) => pkg.name)).toEqual([
      'lib',
      'tool',
    ]);
    expect(filterPackages(packages, { repository: 'acme/app' }).map((pkg) => pkg.name)).toEqual([
      'app',
    ]);
    expect(filterPackages(packages, { query: 'ACME/L' }).map((pkg) => pkg.name)).toEqual(['lib']);
  });
  test('summary counts by type and visibility', () => {
    expect(summarisePackages(packages)).toEqual({
      total: 3,
      byType: { container: 1, npm: 2 },
      publicCount: 2,
      privateCount: 1,
    });
  });
});
