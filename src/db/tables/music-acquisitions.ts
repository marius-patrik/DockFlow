import { index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';

export const musicAcquisitions = pgTable(
  'music_acquisitions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    input: text('input').notNull(),
    status: text('status').notNull().default('queued'),
    error: text('error'),
    trackId: integer('track_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_acquisitions_user_status_idx').on(table.userId, table.status)],
);
