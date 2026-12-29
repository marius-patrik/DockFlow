import { describe, expect, test } from 'bun:test';
import { diffRows } from '@/lib/panel-ux/diff-rows';
import { exportScheduleDue } from '@/lib/panel-ux/export-schedule-due';
import { exportScheduleNextRun } from '@/lib/panel-ux/export-schedule-next-run';
import type { ExportSchedule } from '@/lib/panel-ux/export-schedule-types';
import { parseExportSchedules } from '@/lib/panel-ux/parse-export-schedules';
import { resolveScheduledExportRun } from '@/lib/panel-ux/resolve-scheduled-export-run';

const schedule: ExportSchedule = {
  connectionId: null,
  schema: 'public',
  table: 'notes',
  format: 'csv',
  intervalHours: 24,
  createdAt: 1_000,
  lastRunAt: null,
};

describe('data diff duplicate keys (PLAN row 48)', () => {
  test('duplicate keys match in order and surplus rows are added/removed', () => {
    const left = [
      { id: 1, v: 'a' },
      { id: 1, v: 'b' },
      { id: 2, v: 'gone' },
    ];
    const right = [
      { id: 1, v: 'a' },
      { id: 1, v: 'changed' },
      { id: 1, v: 'extra' },
      { id: 3, v: 'new' },
    ];
    const diff = diffRows(left, right, ['id'], ['id', 'v']);
    expect(diff.unchangedCount).toBe(1);
    expect(diff.changed).toEqual([
      { key: { id: 1 }, changes: [{ column: 'v', before: 'b', after: 'changed' }] },
    ]);
    expect(diff.removed).toEqual([{ id: 2, v: 'gone' }]);
    expect(diff.added).toEqual([
      { id: 1, v: 'extra' },
      { id: 3, v: 'new' },
    ]);
  });

  test('typed values never phantom-diff: 1 differs from "1", null equals missing', () => {
    const diff = diffRows(
      [{ id: 1, v: 1 }, { id: 2 }],
      [
        { id: 1, v: '1' },
        { id: 2, v: null },
      ],
      ['id'],
      ['id', 'v'],
    );
    expect(diff.unchangedCount).toBe(1);
    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]?.changes[0]?.column).toBe('v');
  });
});

describe('scheduled exports (PLAN row 48)', () => {
  test('next run is one interval after creation or last run, whichever is later', () => {
    expect(exportScheduleNextRun(schedule)).toBe(1_000 + 24 * 3_600_000);
    expect(exportScheduleNextRun({ ...schedule, lastRunAt: 5_000 })).toBe(5_000 + 24 * 3_600_000);
    expect(exportScheduleDue(schedule, exportScheduleNextRun(schedule))).toBe(true);
    expect(exportScheduleDue(schedule, exportScheduleNextRun(schedule) - 1)).toBe(false);
  });

  test('a due slot runs once, waits while running, and retries after failure', () => {
    const due = exportScheduleNextRun(schedule);
    expect(
      resolveScheduledExportRun({ schedule, now: due - 1, attemptedNextRun: 0, running: false }),
    ).toBe('wait');
    expect(
      resolveScheduledExportRun({ schedule, now: due, attemptedNextRun: 0, running: false }),
    ).toBe('run');
    expect(
      resolveScheduledExportRun({ schedule, now: due, attemptedNextRun: due, running: true }),
    ).toBe('wait');
    // Failure clears the claim (attemptedNextRun back to 0): same due
    // slot is offered again on the next check instead of being skipped.
    expect(
      resolveScheduledExportRun({
        schedule,
        now: due + 30_000,
        attemptedNextRun: 0,
        running: false,
      }),
    ).toBe('run');
    // Success records lastRunAt, so the slot is no longer due.
    const done = { ...schedule, lastRunAt: due };
    expect(
      resolveScheduledExportRun({
        schedule: done,
        now: due + 30_000,
        attemptedNextRun: due,
        running: false,
      }),
    ).toBe('wait');
  });

  test('persisted schedules parse strictly and dedupe by identity', () => {
    const raw = JSON.stringify([
      schedule,
      schedule,
      { ...schedule, table: 'other', intervalHours: 5 },
      { ...schedule, table: '' },
      'junk',
    ]);
    expect(parseExportSchedules(raw)).toEqual([schedule]);
    expect(parseExportSchedules('not json')).toEqual([]);
    expect(parseExportSchedules(null)).toEqual([]);
  });
});
