import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { LocalBlobStore } from '../blob-store';
import { type DbExportSchedule, dbExportSchedules } from '../db/schema';
import { ensurePersonalWorkspaceId } from '../personal-workspace';
import { hostProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { requireTupleCursor } from '../require-keyset-cursor';
import { sortedKeysetPage } from '../sorted-keyset-page';
import { assertTableAccessible } from './assert-table-accessible';
import { schemaTable } from './database-inputs';
import { ownedConnection } from './owned-connection';

/**
 * Server-side scheduled exports (PLAN row 55): the panel manages
 * schedules through these procedures and the runner
 * (`export-schedules/export-schedule-runner.ts`) executes them
 * whether or not the table is open. Host-access gated like every
 * database procedure; every row is owner-scoped, and creating a
 * schedule re-checks table accessibility + connection ownership so
 * a schedule can never export what its owner cannot read.
 */

function publicSchedule(row: DbExportSchedule) {
  return {
    id: row.id,
    connectionId: row.connectionId,
    schema: row.schemaName,
    table: row.tableName,
    format: row.format as 'csv' | 'json',
    intervalHours: row.intervalHours,
    createdAt: row.createdAt.getTime(),
    lastRunAt: row.lastRunAt?.getTime() ?? null,
    lastStatus: row.lastStatus,
    lastError: row.lastError,
    lastRowCount: row.lastRowCount,
    lastFileName: row.lastFileName,
    hasDownload: row.lastBlobSha !== null,
  };
}

const scheduleTarget = schemaTable.extend({ format: z.enum(['csv', 'json']) });

function targetWhere(userId: string, input: z.infer<typeof scheduleTarget>) {
  return and(
    eq(dbExportSchedules.userId, userId),
    input.connectionId
      ? eq(dbExportSchedules.connectionId, input.connectionId)
      : isNull(dbExportSchedules.connectionId),
    eq(dbExportSchedules.schemaName, input.schema),
    eq(dbExportSchedules.tableName, input.table),
    eq(dbExportSchedules.format, input.format),
  );
}

export const databaseExportScheduleProcedures = {
  exportSchedules: hostProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(dbExportSchedules)
        .where(eq(dbExportSchedules.userId, ctx.session.user.id))
        .orderBy(desc(dbExportSchedules.createdAt), desc(dbExportSchedules.id));
      const schedules = rows.map((row) => ({
        ...publicSchedule(row),
        createdAtDate: row.createdAt,
      }));
      const page = sortedKeysetPage(schedules, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'desc',
        keyOf: (row) => ({ key: row.createdAtDate.toISOString(), id: row.id }),
      });
      return {
        items: page.items.map(({ createdAtDate: _createdAtDate, ...schedule }) => schedule),
        nextCursor: page.nextCursor,
      };
    }),

  setExportSchedule: hostProcedure
    .input(
      scheduleTarget.extend({
        intervalHours: z.union([z.literal(1), z.literal(24), z.literal(168)]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      if (input.connectionId) await ownedConnection(ctx.session.user.id, input.connectionId);
      const db = requireDb();
      const [existing] = await db
        .select()
        .from(dbExportSchedules)
        .where(targetWhere(ctx.session.user.id, input))
        .limit(1);
      if (existing) {
        const [updated] = await db
          .update(dbExportSchedules)
          .set({ intervalHours: input.intervalHours, updatedAt: new Date() })
          .where(eq(dbExportSchedules.id, existing.id))
          .returning();
        return publicSchedule(updated as DbExportSchedule);
      }
      const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
      const [created] = await db
        .insert(dbExportSchedules)
        .values({
          userId: ctx.session.user.id,
          workspaceId,
          connectionId: input.connectionId ?? null,
          schemaName: input.schema,
          tableName: input.table,
          format: input.format,
          intervalHours: input.intervalHours,
        })
        .returning();
      return publicSchedule(created as DbExportSchedule);
    }),

  removeExportSchedule: hostProcedure.input(scheduleTarget).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const removed = await db
      .delete(dbExportSchedules)
      .where(targetWhere(ctx.session.user.id, input))
      .returning({ id: dbExportSchedules.id });
    return { removed: removed.length };
  }),

  exportScheduleDownload: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(dbExportSchedules)
        .where(
          and(
            eq(dbExportSchedules.id, input.id),
            eq(dbExportSchedules.userId, ctx.session.user.id),
          ),
        )
        .limit(1);
      if (!row?.lastBlobSha) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'No scheduled export to download yet' });
      }
      const bytes = await new LocalBlobStore().get(row.lastBlobSha);
      return {
        fileName: row.lastFileName ?? `${row.tableName}-all.${row.format}`,
        contentType:
          row.format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
        content: new TextDecoder().decode(bytes),
      };
    }),
};
