import type { ExportSchedule } from './export-schedule-types';

export function exportScheduleNextRun(schedule: ExportSchedule): number {
  return Math.max(schedule.createdAt, schedule.lastRunAt ?? 0) + schedule.intervalHours * 3_600_000;
}
