import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

export const musicAcquisitions = pgTable(
  'music_acquisitions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    kind: text('kind').notNull(),
    input: text('input').notNull(),
    status: text('status').notNull().default('queued'),
    error: text('error'),
    trackId: integer('track_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_acquisitions_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('music_acquisitions', table.workspaceId),
    index('music_acquisitions_user_status_idx').on(table.userId, table.status),
    index('music_acquisitions_active_idx')
      .on(table.userId, table.createdAt)
      .where(sql`${table.status} in ('queued', 'downloading')`),
    check('music_acquisitions_kind', sql`${table.kind} in ('magnet', 'youtube', 'http')`),
    check(
      'music_acquisitions_status',
      sql`${table.status} in ('queued', 'downloading', 'done', 'failed')`,
    ),
  ],
);
