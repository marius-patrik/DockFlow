import { boolean, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { workspaceIdColumn } from '../workspace-id-column';
import { musicPodcasts } from './music-podcasts';

/** Podcast episodes (music slice 9): feed snapshot + per-account resume
 *  position and played state; guid dedupes across refreshes. */
export const musicPodcastEpisodes = pgTable(
  'music_podcast_episodes',
  {
    id: serial('id').primaryKey(),
    podcastId: integer('podcast_id')
      .notNull()
      .references(() => musicPodcasts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    guid: text('guid').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    audioUrl: text('audio_url').notNull(),
    audioType: text('audio_type').notNull().default(''),
    durationSec: integer('duration_sec'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    episodeNo: integer('episode_no'),
    seasonNo: integer('season_no'),
    chaptersUrl: text('chapters_url').notNull().default(''),
    transcriptUrl: text('transcript_url').notNull().default(''),
    positionSec: integer('position_sec').notNull().default(0),
    played: boolean('played').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_podcast_episodes_workspace_idx').on(table.workspaceId, table.userId),
    index('music_podcast_episodes_podcast_idx').on(table.podcastId),
    index('music_podcast_episodes_user_idx').on(table.userId),
  ],
);
