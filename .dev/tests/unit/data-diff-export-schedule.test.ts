import { describe, expect, test } from 'bun:test';
import { diffRows } from '@dockflow/lib/panel-ux/diff-rows';
import { exportScheduleDue } from '@dockflow/lib/panel-ux/export-schedule-due';
import { exportScheduleNextRun } from '@dockflow/lib/panel-ux/export-schedule-next-run';
import type { ExportSchedule } from '@dockflow/lib/panel-ux/export-schedule-types';
import { parseExportSchedules } from '@dockflow/lib/panel-ux/parse-export-schedules';
import { resolveScheduledExportRun } from '@dockflow/lib/panel-ux/resolve-scheduled-export-run';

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

describe('server scheduled exports (PLAN 55)', () => {
  test('due decision collapses missed intervals, backs off failures, respects running claims', async () => {
    const { isExportScheduleDue } = await import(
      '../../../packages/server/src/database/export-schedules/is-export-schedule-due'
    );
    const created = new Date(1_000_000);
    const base = {
      intervalHours: 24,
      createdAt: created,
      lastRunAt: null,
      lastStatus: null,
      updatedAt: created,
    };
    const dueAt = created.getTime() + 24 * 3_600_000;
    expect(isExportScheduleDue(base, dueAt - 1)).toBe(false);
    expect(isExportScheduleDue(base, dueAt)).toBe(true);
    // A week late still runs once (missed intervals collapse).
    expect(isExportScheduleDue(base, dueAt + 7 * 24 * 3_600_000)).toBe(true);
    // Fresh failure backs off; after the backoff it retries the slot.
    const failed = { ...base, lastStatus: 'error', updatedAt: new Date(dueAt) };
    expect(isExportScheduleDue(failed, dueAt + 60_000)).toBe(false);
    expect(isExportScheduleDue(failed, dueAt + 16 * 60_000)).toBe(true);
    // A live claim blocks other instances; a stale claim re-runs.
    const running = { ...base, lastStatus: 'running', updatedAt: new Date(dueAt) };
    expect(isExportScheduleDue(running, dueAt + 60_000)).toBe(false);
    expect(isExportScheduleDue(running, dueAt + 31 * 60_000)).toBe(true);
    // Success advances the slot.
    const done = { ...base, lastStatus: 'ok', lastRunAt: new Date(dueAt) };
    expect(isExportScheduleDue(done, dueAt + 60_000)).toBe(false);
  });

  test('runner export pages the whole table, stores bytes, and refuses past the cap', async () => {
    const { runExportSchedule } = await import(
      '../../../packages/server/src/database/export-schedules/run-export-schedule'
    );
    const allRows = Array.from({ length: 2500 }, (_, i) => ({ id: i, name: `n${i}` }));
    const driver = {
      table: async () => ({
        columns: [
          {
            name: 'id',
            type: 'integer',
            nullable: false,
            default: null,
            primaryKey: true,
            foreignKey: null,
          },
          {
            name: 'name',
            type: 'text',
            nullable: true,
            default: null,
            primaryKey: false,
            foreignKey: null,
          },
        ],
        indexes: [],
      }),
      rows: async (input: { limit: number; offset: number }) => ({
        rows: allRows.slice(input.offset, input.offset + input.limit),
        total: allRows.length,
      }),
    };
    let stored: Uint8Array | null = null;
    const store = {
      put: async (bytes: Uint8Array) => {
        stored = bytes;
        return {
          sha256: 'a'.repeat(64),
          sizeBytes: bytes.byteLength,
          storageKey: 'aa/aa/x',
          deduped: false,
        };
      },
      putFile: async (sourcePath: string) => {
        const bytes = new Uint8Array(await Bun.file(sourcePath).arrayBuffer());
        stored = bytes;
        return {
          sha256: 'a'.repeat(64),
          sizeBytes: bytes.byteLength,
          storageKey: 'aa/aa/x',
          deduped: false,
        };
      },
      get: async () => stored as Uint8Array,
      head: async () => null,
      delete: async () => true,
    };
    const result = await runExportSchedule({
      driver: driver as never,
      store,
      schema: 'public',
      table: 'notes',
      format: 'csv',
    });
    expect(result.rowCount).toBe(2500);
    expect(result.fileName).toBe('notes-all.csv');
    const text = new TextDecoder().decode(stored as unknown as Uint8Array);
    expect(text.split('\r\n').length).toBe(2501);
    expect(text.startsWith('id,name\r\n0,n0')).toBe(true);
    expect(text.endsWith('2499,n2499')).toBe(true);

    const json = await runExportSchedule({
      driver: driver as never,
      store,
      schema: 'public',
      table: 'notes',
      format: 'json',
    });
    expect(json.rowCount).toBe(2500);
    const parsed = JSON.parse(
      new TextDecoder().decode(stored as unknown as Uint8Array),
    ) as unknown[];
    expect(parsed.length).toBe(2500);

    await expect(
      runExportSchedule({
        driver: driver as never,
        store,
        schema: 'public',
        table: 'notes',
        format: 'csv',
        maxBytes: 100,
      }),
    ).rejects.toThrow(/exceeds the 100-byte cap/);
  });
});
