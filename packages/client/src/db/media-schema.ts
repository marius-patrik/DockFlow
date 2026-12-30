import { sql } from 'drizzle-orm';
import { bigint, check, index, integer, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { blobs } from './blob-schema';
import { appSchema } from './namespaces';
import { nodes } from './nodes-schema';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * Unified media asset (database.md §1, migration 0066): the one row
 * music and video both point at for stream metadata — duration,
 * codec/container, dimensions, sample rate/channels, bitrate — as a
 * `nodes` subtype (`node_id` PK/FK CASCADE, kind `media`), so
 * sharing/trash/search/derivatives attach to the same identity.
 * `music_tracks.media_asset_node_id` and
 * `video_library_items.media_asset_node_id` FK here (unique per
 * source row); a database trigger
 * (`packages/server/src/db/media-asset-sql.ts`) creates the
 * node+asset on every track/item insert and keeps the metadata
 * columns in sync on update, so no writer can create a track or
 * video item without its unified asset. Bytes stay in `blobs`
 * (`blob_sha`, restrict: an asset never orphans its source bytes).
 */
export const mediaAssets = appSchema.table(
  'media_assets',
  {
    nodeId: uuid('node_id')
      .primaryKey()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    kind: text('kind').notNull(),
    blobSha: text('blob_sha').references(() => blobs.sha256, { onDelete: 'restrict' }),
    durationMs: bigint('duration_ms', { mode: 'number' }),
    codec: text('codec'),
    container: text('container'),
    width: integer('width'),
    height: integer('height'),
    sampleRate: integer('sample_rate'),
    channels: integer('channels'),
    bitrateKbps: integer('bitrate_kbps'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('media_assets_workspace_kind_idx').on(table.workspaceId, table.kind),
    index('media_assets_owner_idx').on(table.ownerId, table.kind),
    index('media_assets_blob_idx').on(table.blobSha),
    check('media_assets_kind', sql`${table.kind} in ('audio', 'video', 'image')`),
    check(
      'media_assets_duration_nonneg',
      sql`${table.durationMs} is null or ${table.durationMs} >= 0`,
    ),
    check(
      'media_assets_dimensions_positive',
      sql`(${table.width} is null or ${table.width} > 0) and (${table.height} is null or ${table.height} > 0)`,
    ),
    check(
      'media_assets_audio_positive',
      sql`(${table.sampleRate} is null or ${table.sampleRate} > 0) and (${table.channels} is null or ${table.channels} > 0) and (${table.bitrateKbps} is null or ${table.bitrateKbps} > 0)`,
    ),
    check('media_assets_size_nonneg', sql`${table.sizeBytes} is null or ${table.sizeBytes} >= 0`),
    schemaVersionCheck('media_assets', table.schemaVersion),
  ],
);

export type MediaAsset = typeof mediaAssets.$inferSelect;
export type NewMediaAsset = typeof mediaAssets.$inferInsert;
