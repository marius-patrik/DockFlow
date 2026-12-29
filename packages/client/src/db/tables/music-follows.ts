import { index, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';

/** Account follows for the music activity feed (music slice 17). */
export const musicFollows = pgTable(
  'music_follows',
  {
    id: serial('id').primaryKey(),
    followerId: text('follower_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    followeeId: text('followee_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_follows_pair_idx').on(table.followerId, table.followeeId),
    index('music_follows_followee_idx').on(table.followeeId),
  ],
);
