import { boolean, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { musicShares } from './music-shares';

/** Comments on shares (music slice 17); hidden = removed by owner/author. */
export const musicShareComments = pgTable(
  'music_share_comments',
  {
    id: serial('id').primaryKey(),
    shareId: integer('share_id')
      .notNull()
      .references(() => musicShares.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    hidden: boolean('hidden').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_share_comments_share_created_idx').on(table.shareId, table.createdAt),
    index('music_share_comments_user_idx').on(table.userId),
  ],
);
