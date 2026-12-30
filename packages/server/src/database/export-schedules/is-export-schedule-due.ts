import { exportScheduleNextRun } from '@dockflow/client/lib/panel-ux/export-schedule-next-run';

/**
 * Due decision for the server scheduled-export runner (PLAN row
 * 55), sharing the client's next-run rule: due one interval after
 * creation or last successful run, missed intervals collapse into
 * one run. A failed run does not advance `lastRunAt`; instead the
 * retry waits out a backoff from the failure stamp (`updatedAt`)
 * so a broken connection is retried, not hammered every tick.
 */
export const EXPORT_SCHEDULE_RETRY_BACKOFF_MS = 15 * 60 * 1000;
/** A `running` claim older than this is a crashed runner; run again. */
export const EXPORT_SCHEDULE_RUNNING_STALE_MS = 30 * 60 * 1000;

export function isExportScheduleDue(
  schedule: {
    intervalHours: number;
    createdAt: Date;
    lastRunAt: Date | null;
    lastStatus: string | null;
    updatedAt: Date;
  },
  now: number,
): boolean {
  const nextRun = exportScheduleNextRun({
    connectionId: null,
    schema: '',
    table: '',
    format: 'csv',
    intervalHours: schedule.intervalHours,
    createdAt: schedule.createdAt.getTime(),
    lastRunAt: schedule.lastRunAt?.getTime() ?? null,
  });
  if (now < nextRun) return false;
  if (
    schedule.lastStatus === 'running' &&
    now - schedule.updatedAt.getTime() < EXPORT_SCHEDULE_RUNNING_STALE_MS
  ) {
    return false;
  }
  if (
    schedule.lastStatus === 'error' &&
    now - schedule.updatedAt.getTime() < EXPORT_SCHEDULE_RETRY_BACKOFF_MS
  ) {
    return false;
  }
  return true;
}
