import { getDb } from '@dockflow/client/db/index';
import { user } from '@dockflow/client/db/auth-schema';
import { blobs, dbExportSchedules } from '@dockflow/client/db/schema';
import type { RowsExportFormat } from '@dockflow/client/lib/panel-ux/format-rows-export';
import { and, eq } from 'drizzle-orm';
import { LocalBlobStore } from '../../blob-store';
import { assertTableAccessible } from '../assert-table-accessible';
import { resolveDatabaseDriver } from '../resolve-database-driver';
import { isExportScheduleDue } from './is-export-schedule-due';
import { runExportSchedule } from './run-export-schedule';

/**
 * Server scheduled-export runner (PLAN row 55): ticks on an
 * interval (env `DOCKFLOW_EXPORT_SCHEDULE_MS`, default 60 s, `0`
 * disables for a dedicated runner host) and runs every due
 * schedule whether or not Dockflow is open. Each due schedule is
 * claimed with a conditional `updated_at` update, so overlapping
 * ticks and multiple server instances run it once; the result
 * (blob reference, row count, file name) or the failure (status +
 * message, retry after backoff) lands on the schedule row the
 * panel reads. A failing schedule never takes the runner down.
 */

type Db = NonNullable<ReturnType<typeof getDb>>;

async function runDueSchedules(db: Db, now: number): Promise<number> {
  const schedules = await db
    .select({ schedule: dbExportSchedules, email: user.email })
    .from(dbExportSchedules)
    .innerJoin(user, eq(user.id, dbExportSchedules.userId));
  let ran = 0;
  for (const { schedule, email } of schedules) {
    if (!isExportScheduleDue(schedule, now)) continue;
    // Claim: only the instance whose conditional update lands runs it.
    const claimed = await db
      .update(dbExportSchedules)
      .set({ lastStatus: 'running', updatedAt: new Date(now) })
      .where(
        and(
          eq(dbExportSchedules.id, schedule.id),
          eq(dbExportSchedules.updatedAt, schedule.updatedAt),
        ),
      )
      .returning({ id: dbExportSchedules.id });
    if (claimed.length === 0) continue;
    ran += 1;
    try {
      await assertTableAccessible(
        { id: schedule.userId, email },
        schedule.connectionId,
        schedule.tableName,
      );
      const driver = await resolveDatabaseDriver(schedule.userId, schedule.connectionId);
      const result = await runExportSchedule({
        driver,
        store: new LocalBlobStore(),
        schema: schedule.schemaName,
        table: schedule.tableName,
        format: schedule.format as RowsExportFormat,
      });
      await db
        .insert(blobs)
        .values({
          sha256: result.sha256,
          sizeBytes: result.sizeBytes,
          contentType: result.contentType,
          storageKey: result.storageKey,
        })
        .onConflictDoNothing();
      await db
        .update(dbExportSchedules)
        .set({
          lastRunAt: new Date(),
          lastStatus: 'ok',
          lastError: null,
          lastRowCount: result.rowCount,
          lastFileName: result.fileName,
          lastBlobSha: result.sha256,
          updatedAt: new Date(),
        })
        .where(eq(dbExportSchedules.id, schedule.id));
      console.log(
        `[export-schedules] ${schedule.schemaName}.${schedule.tableName} exported ${result.rowCount} rows to ${result.fileName}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await db
        .update(dbExportSchedules)
        .set({
          lastStatus: 'error',
          lastError: message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(eq(dbExportSchedules.id, schedule.id))
        .catch((updateError: unknown) => {
          console.error('[export-schedules] recording failure failed:', updateError);
        });
      console.error(
        `[export-schedules] ${schedule.schemaName}.${schedule.tableName} failed: ${message}`,
      );
    }
  }
  return ran;
}

export async function runExportScheduleTick(now: number = Date.now()): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  return runDueSchedules(db, now);
}

export function startExportScheduleRunner(): ReturnType<typeof setInterval> | null {
  const raw = process.env.DOCKFLOW_EXPORT_SCHEDULE_MS;
  const intervalMs = raw === undefined ? 60_000 : Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0) return null;
  const tick = () =>
    void runExportScheduleTick().catch((error: unknown) => {
      console.error('[export-schedules] tick failed:', error);
    });
  const first = setTimeout(tick, 15_000);
  first.unref?.();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return timer;
}
