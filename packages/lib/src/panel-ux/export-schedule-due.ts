import { exportScheduleNextRun } from './export-schedule-next-run';
import type { ExportSchedule } from './export-schedule-types';

export function exportScheduleDue(schedule: ExportSchedule, now: number): boolean {
  return now >= exportScheduleNextRun(schedule);
}
