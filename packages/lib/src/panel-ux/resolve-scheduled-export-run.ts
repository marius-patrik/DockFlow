import { exportScheduleNextRun } from './export-schedule-next-run';
import type { ExportSchedule } from './export-schedule-types';

/**
 * Decide one scheduled-export check (PLAN row 48): a schedule runs
 * when it is due, no run is already in flight, and this due slot has
 * not already succeeded. A failed attempt clears its claim (the
 * caller resets `attemptedNextRun` to 0), so the next check retries
 * the same due slot instead of silently skipping the export until
 * the table is reopened; missed intervals still collapse into the
 * one run exportScheduleNextRun names.
 */
export function resolveScheduledExportRun(input: {
  schedule: ExportSchedule;
  now: number;
  attemptedNextRun: number;
  running: boolean;
}): 'run' | 'wait' {
  if (input.running) return 'wait';
  const nextRun = exportScheduleNextRun(input.schedule);
  if (input.now < nextRun) return 'wait';
  if (input.attemptedNextRun === nextRun) return 'wait';
  return 'run';
}
