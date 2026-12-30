import { index, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';

/** Account follows for the music activity feed (music slice 17). */
export const musicFollows = appSchema.table(
  'music_follows',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    followerId: text('follower_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    followeeId: text('followee_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_follows_uuid_id_idx').on(table.uuidId),
    uniqueIndex('music_follows_pair_idx').on(table.followerId, table.followeeId),
    index('music_follows_followee_idx').on(table.followeeId),
  ],
);
