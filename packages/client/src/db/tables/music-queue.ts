import { boolean, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';

/** Persisted playback queue per account (music slice 2): item snapshots
 * (trackId + title/artist/artwork/url) so catalogue previews queue too. */
export const musicQueue = pgTable('music_queue', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  items: jsonb('items').notNull().default([]),
  currentIndex: integer('current_index').notNull().default(-1),
  contextLabel: text('context_label').notNull().default(''),
  shuffle: boolean('shuffle').notNull().default(false),
  repeat: text('repeat').notNull().default('off'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
