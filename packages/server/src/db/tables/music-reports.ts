import { sql } from 'drizzle-orm';
import { check, index, integer, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';
import { musicShareComments } from './music-share-comments';
import { musicShares } from './music-shares';

/** Reports on shares/comments for owner review (music slice 17). */
export const musicReports = appSchema.table(
  'music_reports',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    shareId: integer('share_id').references(() => musicShares.id, { onDelete: 'cascade' }),
    commentId: integer('comment_id').references(() => musicShareComments.id, {
      onDelete: 'cascade',
    }),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_reports_uuid_id_idx').on(table.uuidId),
    index('music_reports_reporter_idx').on(table.reporterId),
    index('music_reports_share_idx').on(table.shareId),
    index('music_reports_comment_idx').on(table.commentId),
    // A report targets a share, optionally narrowed to one comment.
    check('music_reports_has_target', sql`num_nonnulls(${table.shareId}, ${table.commentId}) >= 1`),
  ],
);
