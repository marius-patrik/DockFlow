import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { blobs } from '../blob-schema';
import { jsonbGinIndex } from '../jsonb-gin-index';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { mediaAssets } from '../media-schema';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** Music library tracks (.agents/requirements/music-app.md): one logical recording,
 *  residency client|server|remote; server bytes in data/music/objects. */
/** Closed provenance set for `music_tracks.source` (database.md §14):
 *  every writer names one of these; the CHECK below mirrors it. */
export const MUSIC_TRACK_SOURCES = [
  'catalogue',
  'upload',
  'scan',
  'workspace',
  'ssh-host',
  'client-device',
  'creation',
  'shared',
  'backup-restore',
  'magnet',
  'youtube',
  'http',
] as const;
export type MusicTrackSource = (typeof MUSIC_TRACK_SOURCES)[number];

export const musicTracks = appSchema.table(
  'music_tracks',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    title: text('title').notNull(),
    artist: text('artist').notNull().default(''),
    album: text('album').notNull().default(''),
    durationMs: integer('duration_ms'),
    isrc: text('isrc'),
    artworkUrl: text('artwork_url'),
    previewUrl: text('preview_url'),
    residency: text('residency').notNull().default('remote'),
    location: text('location'),
    /** Registered blob for the server bytes (DB-8, #323): expand step —
     *  `location` stays the read path until the contract step drops it. */
    blobSha: text('blob_sha').references(() => blobs.sha256, { onDelete: 'restrict' }),
    /** Unified media asset (database.md §1): trigger-maintained
     *  `media_assets` row this track points at; null only between
     *  insert and the trigger in the same transaction. */
    mediaAssetNodeId: uuid('media_asset_node_id').references(() => mediaAssets.nodeId, {
      onDelete: 'set null',
    }),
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
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_tracks_uuid_id_idx').on(table.uuidId),
    index('music_tracks_workspace_idx').on(table.workspaceId, table.userId),
    index('music_tracks_user_created_idx').on(table.userId, table.createdAt),
    index('music_tracks_user_title_idx').on(table.userId, table.title),
    index('music_tracks_user_artist_idx').on(table.userId, table.artist),
    index('music_tracks_blob_idx').on(table.blobSha),
    uniqueIndex('music_tracks_media_asset_idx').on(table.mediaAssetNodeId),
    index('music_tracks_user_residency_created_idx').on(
      table.userId,
      table.residency,
      table.createdAt,
    ),
    check('music_tracks_residency', sql`${table.residency} in ('client', 'server', 'remote')`),
    check(
      'music_tracks_source',
      sql`${table.source} in ('catalogue', 'upload', 'scan', 'workspace', 'ssh-host', 'client-device', 'creation', 'shared', 'backup-restore', 'magnet', 'youtube', 'http')`,
    ),
    check(
      'music_tracks_size_bytes_nonneg',
      sql`${table.sizeBytes} is null or ${table.sizeBytes} >= 0`,
    ),
    check('music_tracks_rating_range', sql`${table.rating} between 0 and 5`),
    schemaVersionCheck('music_tracks', table.schemaVersion),
    jsonbSizeCheck('music_tracks', table.externalRefs, 'auxiliary'),
    jsonbSizeCheck('music_tracks', table.extendedMetadata, 'metadata'),
    jsonbGinIndex('music_tracks', table.extendedMetadata),
    jsonbSizeCheck('music_tracks', table.fileMetadata, 'metadata'),
    jsonbSizeCheck('music_tracks', table.analysis, 'metadata'),
  ],
);
