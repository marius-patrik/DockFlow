/**
 * Scheduled whole-table exports (§20 Database): one schedule per
 * connection/schema/table/format, persisted locally, checked while
 * Dockflow is open. A schedule is due one interval after it was created
 * or last ran, whichever is later; missed intervals collapse into a
 * single run instead of replaying every missed slot.
 */
import type { RowsExportFormat } from './format-rows-export';

export interface ExportSchedule {
  connectionId: number | null;
  schema: string;
  table: string;
  format: RowsExportFormat;
  intervalHours: number;
  createdAt: number;
  lastRunAt: number | null;
}

export const EXPORT_SCHEDULE_INTERVALS = [1, 24, 24 * 7] as const;
