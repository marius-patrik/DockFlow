import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';

/**
 * One saved Dockview layout per user. `data` is the opaque JSON blob the
 * client produces (Dockview `api.toJSON()` wrapped with a version), stored
 * as-is so the layout format can evolve without migrations.
 */
export const layouts = pgTable(
  'layouts',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    data: jsonb('data').notNull(),
    schemaVersion: schemaVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [schemaVersionCheck('layouts', table.schemaVersion)],
);

export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;

/**
 * Per-user settings values (flat key/value JSON produced by the settings
 * panel from the `settings.yaml` schema at the project root). Stored as
 * opaque jsonb so the schema can evolve without migrations.
 */
export const userSettings = pgTable(
  'user_settings',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    data: jsonb('data').notNull(),
    schemaVersion: schemaVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [schemaVersionCheck('user_settings', table.schemaVersion)],
);

export type UserSettings = typeof userSettings.$inferSelect;

/** Saved Mermaid diagrams, per user. */
export const diagrams = pgTable(
  'diagrams',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('diagrams_user_updated_idx').on(table.userId, table.updatedAt)],
);

export type Diagram = typeof diagrams.$inferSelect;

/** Illustrator artwork documents, per user. `document` is the scene
 * model (docs/plans/illustrator-editor.md §2) as jsonb. */
export const illustratorDocuments = pgTable(
  'illustrator_documents',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    document: jsonb('document').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('illustrator_documents_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('illustrator_documents', table.schemaVersion),
  ],
);

export type IllustratorDocument = typeof illustratorDocuments.$inferSelect;

/** Slide presentations, per user. `deck` is the SlideDeck model jsonb. */
export const presentations = pgTable(
  'presentations',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    deck: jsonb('deck').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('presentations_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('presentations', table.schemaVersion),
  ],
);

export type Presentation = typeof presentations.$inferSelect;

/** Sheet workbooks, per user. `workbook` is the SheetWorkbook snapshot
 * (docs/plans/sheet-app.md) as jsonb; calculation/xlsx run server-side. */
export const sheetWorkbooks = pgTable(
  'sheet_workbooks',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    workbook: jsonb('workbook').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('sheet_workbooks_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('sheet_workbooks', table.schemaVersion),
  ],
);

export type SheetWorkbookRow = typeof sheetWorkbooks.$inferSelect;

/** Blender editor scenes, per user. `document` is the authoritative
 * scene document (docs/plans/blender-editor.md §2) as jsonb. */
export const blenderScenes = pgTable(
  'blender_scenes',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    document: jsonb('document').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('blender_scenes_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('blender_scenes', table.schemaVersion),
  ],
);

export type BlenderScene = typeof blenderScenes.$inferSelect;

/** CAD designs, per user. `document` is the feature program
 * (docs/plans/fusion360-editor.md) as jsonb; geometry is derived by
 * the OCCT kernel on recompute, never stored. */
export const cadDesigns = pgTable(
  'cad_designs',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    document: jsonb('document').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('cad_designs_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('cad_designs', table.schemaVersion),
  ],
);

export type CadDesignRow = typeof cadDesigns.$inferSelect;

/** Saved external database connections (Postgres/MySQL/SQLite), per user.
 *  Passwords are AES-256-GCM encrypted server-side, never sent to clients. */
export const dbConnections = pgTable(
  'db_connections',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    engine: text('engine').notNull(),
    host: text('host'),
    port: integer('port'),
    database: text('database'),
    username: text('username'),
    passwordEncrypted: text('password_encrypted'),
    ssl: boolean('ssl').notNull().default(false),
    filePath: text('file_path'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('db_connections_user_idx').on(table.userId)],
);

export type DbConnection = typeof dbConnections.$inferSelect;

/**
 * Agent conversations for the Agent panel. `kind` is 'agent' (LiteLLM gateway),
 * 'acp' (coding agent over the Agent Client Protocol, `agentId` = preset id)
 * or 'assistant' (file bridge to Assistant). `model` is the LiteLLM model name for
 * kind 'agent'. Title starts empty and is auto-filled from the first user
 * message when the client does not set one.
 */
export const conversations = pgTable(
  'conversations',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    model: text('model'),
    kind: text('kind').notNull().default('chat'),
    agentId: text('agent_id'),
    // Per-conversation message sequence counter (DB slice 4, #297): the
    // last `chat_messages.seq` handed out. Allocated inside the insert
    // transaction under this row's lock, so seq order is commit order —
    // a global serial is assigned at insert and can land below an
    // already-advanced read cursor (cursor-skip).
    lastSeq: bigint('last_seq', { mode: 'number' }).notNull().default(0),
    // Owner read cursor: highest seq the owner has read. Unread =
    // lastSeq - lastReadSeq. Monotonic; clamped to lastSeq on write.
    lastReadSeq: bigint('last_read_seq', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('conversations_user_updated_idx').on(table.userId, table.updatedAt),
    check(
      'conversations_seq_cursor_range',
      sql`${table.lastSeq} >= 0 and ${table.lastReadSeq} >= 0 and ${table.lastReadSeq} <= ${table.lastSeq}`,
    ),
  ],
);

export type Conversation = typeof conversations.$inferSelect;

/**
 * Agent messages. `parts` is the AI SDK UIMessage parts array stored as
 * opaque jsonb so text/tool/reasoning parts round-trip without migrations.
 * `seq` is the per-conversation sequence (DB slice 4, #297): gapless from
 * the `conversations.last_seq` counter, allocated in the insert
 * transaction. Nullable only for rows predating the column — they are
 * backfilled in id order on first access (see server/agent/agent-seq.ts),
 * after which every row carries a seq. History pages by keyset cursor on
 * (conversation_id, seq), never OFFSET.
 */
export const agentMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    seq: bigint('seq', { mode: 'number' }),
    role: text('role').notNull(),
    parts: jsonb('parts').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('chat_messages_conversation_seq_idx').on(table.conversationId, table.seq),
    check('chat_messages_seq_positive', sql`${table.seq} is null or ${table.seq} > 0`),
  ],
);

export type AgentMessage = typeof agentMessages.$inferSelect;

/** Music library tracks (docs/plans/music-app.md): one logical recording,
 *  residency client|server|remote; server bytes in data/music/objects. */
export const musicTracks = pgTable(
  'music_tracks',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    artist: text('artist').notNull().default(''),
    album: text('album').notNull().default(''),
    durationMs: integer('duration_ms'),
    isrc: text('isrc'),
    artworkUrl: text('artwork_url'),
    previewUrl: text('preview_url'),
    residency: text('residency').notNull().default('remote'),
    location: text('location'),
    format: text('format'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    source: text('source').notNull().default('catalogue'),
    externalRefs: jsonb('external_refs').notNull().default([]),
    favourite: boolean('favourite').notNull().default(false),
    albumArtist: text('album_artist').notNull().default(''),
    composer: text('composer').notNull().default(''),
    genre: text('genre').notNull().default(''),
    year: integer('year'),
    trackNo: integer('track_no'),
    discNo: integer('disc_no'),
    rating: integer('rating').notNull().default(0),
    bpm: integer('bpm'),
    musicalKey: text('musical_key').notNull().default(''),
    /** Extended metadata (music slice 29): split artists, identifiers,
     *  classical/sort fields, embedded lyrics, ReplayGain, artwork
     *  provenance — junk-repaired by normalizeExtendedMetadata. */
    extendedMetadata: jsonb('extended_metadata').notNull().default({}),
    /** Last tag snapshot read from the server file (slice 29), for the
     *  file-vs-database conflict view; null until a file is probed. */
    fileMetadata: jsonb('file_metadata'),
    /** Server audio analysis (music slice 11): loudness/energy columns are
     *  filterable; the full result (key/Camelot, segments, confidences)
     *  lives in `analysis`. */
    loudnessLufs: real('loudness_lufs'),
    truePeakDb: real('true_peak_db'),
    energy: real('energy'),
    danceability: real('danceability'),
    valence: real('valence'),
    analysis: jsonb('analysis'),
    analyzedAt: timestamp('analyzed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_tracks_user_created_idx').on(table.userId, table.createdAt),
    index('music_tracks_user_title_idx').on(table.userId, table.title),
    index('music_tracks_user_artist_idx').on(table.userId, table.artist),
    check(
      'music_tracks_size_bytes_nonneg',
      sql`${table.sizeBytes} is null or ${table.sizeBytes} >= 0`,
    ),
    check('music_tracks_rating_range', sql`${table.rating} between 0 and 5`),
  ],
);
export const musicPlaylists = pgTable(
  'music_playlists',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    trackIds: jsonb('track_ids').notNull().default([]),
    /** manual = stored trackIds; smart = rules evaluated live (slice 5). */
    kind: text('kind').notNull().default('manual'),
    rules: jsonb('rules'),
    /** Playlist depth (slice 37): description, cover, folder, pinned,
     *  visibility, trash, collaborators, version history, activity —
     *  junk-repaired by normalizePlaylistDetails. */
    details: jsonb('details').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_playlists_user_updated_idx').on(table.userId, table.updatedAt)],
);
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
export const musicAcquisitions = pgTable(
  'music_acquisitions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    input: text('input').notNull(),
    status: text('status').notNull().default('queued'),
    error: text('error'),
    trackId: integer('track_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_acquisitions_user_status_idx').on(table.userId, table.status)],
);

/** Play history per account (music slice 3): snapshot title/artist so
 *  catalogue previews count too; trackId set for library tracks. */
export const musicHistory = pgTable(
  'music_history',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    trackId: integer('track_id'),
    title: text('title').notNull(),
    artist: text('artist').notNull().default(''),
    album: text('album').notNull().default(''),
    artworkUrl: text('artwork_url'),
    contextLabel: text('context_label').notNull().default(''),
    playedAt: timestamp('played_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_history_user_played_idx').on(table.userId, table.playedAt)],
);
/** Internet radio stations per account (music slice 8): custom URLs and
 *  Radio Browser directory picks, with favourites + recent plays. */
export const musicStations = pgTable(
  'music_stations',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    streamUrl: text('stream_url').notNull(),
    homepage: text('homepage').notNull().default(''),
    favicon: text('favicon').notNull().default(''),
    country: text('country').notNull().default(''),
    language: text('language').notNull().default(''),
    tags: text('tags').notNull().default(''),
    codec: text('codec').notNull().default(''),
    bitrate: integer('bitrate').notNull().default(0),
    source: text('source').notNull().default('custom'),
    externalId: text('external_id').notNull().default(''),
    favourite: boolean('favourite').notNull().default(false),
    playCount: integer('play_count').notNull().default(0),
    lastPlayedAt: timestamp('last_played_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_stations_user_idx').on(table.userId)],
);
/** Podcast subscriptions per account (music slice 9): RSS/Atom feeds
 *  subscribed by URL or Apple directory search; episodes sync on refresh. */
export const musicPodcasts = pgTable(
  'music_podcasts',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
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
  (table) => [index('music_podcasts_user_idx').on(table.userId)],
);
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
    index('music_podcast_episodes_podcast_idx').on(table.podcastId),
    index('music_podcast_episodes_user_idx').on(table.userId),
  ],
);
/** Timestamped episode bookmarks with notes (music slice 9). */
export const musicPodcastBookmarks = pgTable(
  'music_podcast_bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    episodeId: integer('episode_id')
      .notNull()
      .references(() => musicPodcastEpisodes.id, { onDelete: 'cascade' }),
    positionSec: integer('position_sec').notNull().default(0),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_podcast_bookmarks_episode_idx').on(table.episodeId),
    index('music_podcast_bookmarks_user_idx').on(table.userId),
  ],
);
/** Music social profile + per-surface privacy (music slice 17).
 *  Everything defaults private; each surface opts in separately. */
export const musicSocialProfiles = pgTable('music_social_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  profilePublic: boolean('profile_public').notNull().default(false),
  showTopArtists: boolean('show_top_artists').notNull().default(false),
  showRecentPlays: boolean('show_recent_plays').notNull().default(false),
  showPublicPlaylists: boolean('show_public_playlists').notNull().default(false),
  bio: text('bio').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
/** Music share links (music slice 17): a snapshot of track/album/
 *  playlist metadata behind an unguessable token. Audio bytes are
 *  never copied by a share; saving a share copies metadata only. */
export const musicShares = pgTable(
  'music_shares',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    artist: text('artist').notNull().default(''),
    album: text('album').notNull().default(''),
    artworkUrl: text('artwork_url'),
    startSec: integer('start_sec').notNull().default(0),
    tracks: jsonb('tracks').notNull().default([]),
    visibility: text('visibility').notNull().default('link'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revoked: boolean('revoked').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_shares_user_created_idx').on(table.userId, table.createdAt)],
);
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
/** Likes on shared playlists/albums/tracks (music slice 17). */
export const musicShareLikes = pgTable(
  'music_share_likes',
  {
    id: serial('id').primaryKey(),
    shareId: integer('share_id')
      .notNull()
      .references(() => musicShares.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_share_likes_pair_idx').on(table.shareId, table.userId),
    index('music_share_likes_user_idx').on(table.userId),
  ],
);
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
/** Blocked accounts (music slice 17): hides shares/feed both ways. */
export const musicBlocks = pgTable(
  'music_blocks',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    blockedUserId: text('blocked_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_blocks_pair_idx').on(table.userId, table.blockedUserId),
    index('music_blocks_blocked_idx').on(table.blockedUserId),
  ],
);
/** Reports on shares/comments for owner review (music slice 17). */
export const musicReports = pgTable(
  'music_reports',
  {
    id: serial('id').primaryKey(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    shareId: integer('share_id').references(() => musicShares.id, { onDelete: 'cascade' }),
    commentId: integer('comment_id').references(() => musicShareComments.id, {
      onDelete: 'cascade',
    }),
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_reports_reporter_idx').on(table.reporterId),
    index('music_reports_share_idx').on(table.shareId),
    index('music_reports_comment_idx').on(table.commentId),
  ],
);
/** Video library (slice 3): scanned items + watch state per account. */
export const videoLibraryItems = pgTable(
  'video_library_items',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    title: text('title').notNull(),
    kind: text('kind').notNull().default('other'),
    year: integer('year'),
    season: integer('season'),
    episode: integer('episode'),
    durationSec: integer('duration_sec'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    container: text('container'),
    videoCodec: text('video_codec'),
    width: integer('width'),
    height: integer('height'),
    tags: jsonb('tags').notNull().default({}),
    watched: boolean('watched').notNull().default(false),
    favourite: boolean('favourite').notNull().default(false),
    rating: integer('rating').notNull().default(0),
    playCount: integer('play_count').notNull().default(0),
    positionSec: integer('position_sec').notNull().default(0),
    lastPlayedAt: timestamp('last_played_at', { withTimezone: true }),
    missing: boolean('missing').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('video_library_items_user_updated_idx').on(table.userId, table.updatedAt),
    check(
      'video_library_items_size_bytes_nonneg',
      sql`${table.sizeBytes} is null or ${table.sizeBytes} >= 0`,
    ),
    check('video_library_items_rating_range', sql`${table.rating} between 0 and 5`),
  ],
);
export const videoPlaylists = pgTable(
  'video_playlists',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    itemIds: jsonb('item_ids').notNull().default([]),
    smartRules: jsonb('smart_rules'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('video_playlists_user_updated_idx').on(table.userId, table.updatedAt)],
);
export const videoBookmarks = pgTable(
  'video_bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    positionSec: integer('position_sec').notNull(),
    name: text('name').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('video_bookmarks_user_path_idx').on(table.userId, table.path)],
);

export * from './audit-schema';
export * from './blob-schema';
export * from './browser-schema';
export * from './clipboard-schema';
export * from './document-schema';
export * from './github-auth-schema';
/**
 * Playlist membership as real join rows (DB slice 6, issue #298,
 * TODO row 119): replaces the JSONB `track_ids`/`item_ids` arrays as
 * the integrity-bearing copy — a deleted track/item cascades out of
 * every playlist instead of leaving a dangling id in JSON. Position
 * is explicit and unique per playlist; the JSONB arrays stay as the
 * read cache until writers switch over in a follow-up slice.
 */
export const musicPlaylistItems = pgTable(
  'music_playlist_items',
  {
    playlistId: integer('playlist_id')
      .notNull()
      .references(() => musicPlaylists.id, { onDelete: 'cascade' }),
    trackId: integer('track_id')
      .notNull()
      .references(() => musicTracks.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playlistId, table.position] }),
    uniqueIndex('music_playlist_items_playlist_track_idx').on(table.playlistId, table.trackId),
    index('music_playlist_items_track_idx').on(table.trackId),
    check('music_playlist_items_position_nonneg', sql`${table.position} >= 0`),
  ],
);
export const videoPlaylistItems = pgTable(
  'video_playlist_items',
  {
    playlistId: integer('playlist_id')
      .notNull()
      .references(() => videoPlaylists.id, { onDelete: 'cascade' }),
    itemId: integer('item_id')
      .notNull()
      .references(() => videoLibraryItems.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playlistId, table.position] }),
    uniqueIndex('video_playlist_items_playlist_item_idx').on(table.playlistId, table.itemId),
    index('video_playlist_items_item_idx').on(table.itemId),
    check('video_playlist_items_position_nonneg', sql`${table.position} >= 0`),
  ],
);

export * from './idempotency-schema';
export * from './keychain-schema';
export * from './mcp-token-schema';
export * from './nodes-schema';
export * from './pdf-schema';
export * from './search-schema';
export * from './workspace-schema';

/** SSH host registry (docs/plans/ssh-hosts.md). Key/agent auth only. */
export const sshHosts = pgTable(
  'ssh_hosts',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    hostname: text('hostname').notNull(),
    username: text('username'),
    port: integer('port').notNull().default(22),
    identityFile: text('identity_file'),
    proxyJump: text('proxy_jump'),
    defaultPath: text('default_path'),
    sshAlias: text('ssh_alias'),
    authMethod: text('auth_method').notNull().default('chat'),
    credentialItemId: text('credential_item_id'),
    source: text('source').notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ssh_hosts_user_idx').on(table.userId),
    check('ssh_hosts_port_range', sql`${table.port} between 1 and 65535`),
  ],
);
export type SshHost = typeof sshHosts.$inferSelect;

/** Selected host per user; hostId null = Local (the default). */
export const userActiveHost = pgTable(
  'user_active_host',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    hostId: integer('host_id').references(() => sshHosts.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('user_active_host_host_idx').on(table.hostId)],
);
