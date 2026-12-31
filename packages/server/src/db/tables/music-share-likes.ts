import { index, integer, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';
import { musicShares } from './music-shares';

/** Likes on shared playlists/albums/tracks (music slice 17). */
export const musicShareLikes = appSchema.table(
  'music_share_likes',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    shareId: integer('share_id')
      .notNull()
      .references(() => musicShares.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_share_likes_uuid_id_idx').on(table.uuidId),
    uniqueIndex('music_share_likes_pair_idx').on(table.shareId, table.userId),
    index('music_share_likes_user_idx').on(table.userId),
  ],
);
