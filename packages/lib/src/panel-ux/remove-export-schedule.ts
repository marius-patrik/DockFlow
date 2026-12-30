import { exportScheduleKey } from './export-schedule-key';
import type { ExportSchedule } from './export-schedule-types';

export function removeExportSchedule(
  schedules: readonly ExportSchedule[],
  target: Pick<ExportSchedule, 'connectionId' | 'schema' | 'table' | 'format'>,
): ExportSchedule[] {
  const key = exportScheduleKey(target);
  return schedules.filter((schedule) => exportScheduleKey(schedule) !== key);
}
