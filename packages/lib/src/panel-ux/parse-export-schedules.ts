import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { exportScheduleKey } from './export-schedule-key';
import { EXPORT_SCHEDULE_INTERVALS, type ExportSchedule } from './export-schedule-types';

export function parseExportSchedules(raw: string | null): ExportSchedule[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: ExportSchedule[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const candidate = entry as Record<string, unknown>;
      const { connectionId, schema, table, format, intervalHours, createdAt, lastRunAt } =
        candidate;
      if (connectionId !== null && typeof connectionId !== 'number') continue;
      if (typeof schema !== 'string' || !schema || typeof table !== 'string' || !table) continue;
      if (format !== 'csv' && format !== 'json') continue;
      if (
        typeof intervalHours !== 'number' ||
        !(EXPORT_SCHEDULE_INTERVALS as readonly number[]).includes(intervalHours)
      )
        continue;
      if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) continue;
      if (lastRunAt !== null && (typeof lastRunAt !== 'number' || !Number.isFinite(lastRunAt)))
        continue;
      const schedule: ExportSchedule = {
        connectionId: connectionId as number | null,
        schema,
        table,
        format,
        intervalHours,
        createdAt,
        lastRunAt: lastRunAt as number | null,
      };
      const key = exportScheduleKey(schedule);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(schedule);
    }
    return result;
  } catch (error) {
    ignoreCaughtError('parse export schedules', error, 'junk persisted schedules read as none');
    return [];
  }
}
