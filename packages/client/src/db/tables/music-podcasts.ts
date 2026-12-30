import { index, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** Podcast subscriptions per account (music slice 9): RSS/Atom feeds
 *  subscribed by URL or Apple directory search; episodes sync on refresh. */
export const musicPodcasts = pgTable(
  'music_podcasts',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    feedUrl: text('feed_url').notNull(),
    title: text('title').notNull(),
    author: text('author').notNull().default(''),
    description: text('description').notNull().default(''),
    artworkUrl: text('artwork_url').notNull().default(''),
    language: text('language').notNull().default(''),
    website: text('website').notNull().default(''),
    lastFetchedAt: timestamp('last_fetched_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_podcasts_uuid_id_idx').on(table.uuidId),
    index('music_podcasts_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('music_podcasts', table.workspaceId),
    index('music_podcasts_user_idx').on(table.userId),
  ],
);
