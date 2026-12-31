import { exportScheduleKey } from './export-schedule-key';
import type { ExportSchedule } from './export-schedule-types';

export function upsertExportSchedule(
  schedules: readonly ExportSchedule[],
  next: ExportSchedule,
): ExportSchedule[] {
  const key = exportScheduleKey(next);
  return [next, ...schedules.filter((schedule) => exportScheduleKey(schedule) !== key)];
}
