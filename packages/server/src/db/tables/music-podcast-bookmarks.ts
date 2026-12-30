import { index, integer, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';
import { parentWorkspaceIdColumn } from '../workspace-id-column';
import { musicPodcastEpisodes } from './music-podcast-episodes';

/** Timestamped episode bookmarks with notes (music slice 9). */
export const musicPodcastBookmarks = appSchema.table(
  'music_podcast_bookmarks',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    episodeId: integer('episode_id')
      .notNull()
      .references(() => musicPodcastEpisodes.id, { onDelete: 'cascade' }),
    // Expand phase (row 9): parent-derived workspace, stamped from the
    // episode by trigger; composite FK rides the NOT NULL flip.
    workspaceId: parentWorkspaceIdColumn(),
    positionSec: integer('position_sec').notNull().default(0),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_podcast_bookmarks_uuid_id_idx').on(table.uuidId),
    index('music_podcast_bookmarks_workspace_idx').on(table.workspaceId, table.userId),
    index('music_podcast_bookmarks_episode_idx').on(table.episodeId),
    index('music_podcast_bookmarks_user_idx').on(table.userId),
  ],
);
