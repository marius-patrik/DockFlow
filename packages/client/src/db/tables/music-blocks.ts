import { index, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';

/** Blocked accounts (music slice 17): hides shares/feed both ways. */
export const musicBlocks = appSchema.table(
  'music_blocks',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    blockedUserId: text('blocked_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_blocks_uuid_id_idx').on(table.uuidId),
    uniqueIndex('music_blocks_pair_idx').on(table.userId, table.blockedUserId),
    index('music_blocks_blocked_idx').on(table.blockedUserId),
  ],
);
