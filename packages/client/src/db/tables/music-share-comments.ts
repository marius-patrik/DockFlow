import { boolean, index, integer, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';
import { musicShares } from './music-shares';

/** Comments on shares (music slice 17); hidden = removed by owner/author. */
export const musicShareComments = appSchema.table(
  'music_share_comments',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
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
    uniqueIndex('music_share_comments_uuid_id_idx').on(table.uuidId),
    index('music_share_comments_share_created_idx').on(table.shareId, table.createdAt),
    index('music_share_comments_user_idx').on(table.userId),
  ],
);
