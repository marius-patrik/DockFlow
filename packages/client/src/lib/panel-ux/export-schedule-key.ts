import type { ExportSchedule } from './export-schedule-types';

export function exportScheduleKey(
  schedule: Pick<ExportSchedule, 'connectionId' | 'schema' | 'table' | 'format'>,
): string {
  return `${schedule.connectionId ?? 'builtin'}\u0000${schedule.schema}\u0000${schedule.table}\u0000${schedule.format}`;
}
