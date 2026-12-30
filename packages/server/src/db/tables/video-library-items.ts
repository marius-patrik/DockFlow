import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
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

/** Video library (slice 3): scanned items + watch state per account. */
export const videoLibraryItems = appSchema.table(
  'video_library_items',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    path: text('path').notNull(),
    /** Registered blob for the file bytes (DB-8, #323): expand step —
     *  `path` stays the read path until the contract step drops it. */
    blobSha: text('blob_sha').references(() => blobs.sha256, { onDelete: 'restrict' }),
    /** Unified media asset (database.md §1): trigger-maintained
     *  `media_assets` row this item points at. */
    mediaAssetNodeId: uuid('media_asset_node_id').references(() => mediaAssets.nodeId, {
      onDelete: 'set null',
    }),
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
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('video_library_items_uuid_id_idx').on(table.uuidId),
    index('video_library_items_workspace_idx').on(table.workspaceId, table.userId),
    index('video_library_items_user_updated_idx').on(table.userId, table.updatedAt),
    index('video_library_items_blob_idx').on(table.blobSha),
    uniqueIndex('video_library_items_media_asset_idx').on(table.mediaAssetNodeId),
    index('video_library_items_user_kind_updated_idx').on(
      table.userId,
      table.kind,
      table.updatedAt,
    ),
    check('video_library_items_kind', sql`${table.kind} in ('movie', 'show', 'other')`),
    check(
      'video_library_items_size_bytes_nonneg',
      sql`${table.sizeBytes} is null or ${table.sizeBytes} >= 0`,
    ),
    check('video_library_items_rating_range', sql`${table.rating} between 0 and 5`),
    schemaVersionCheck('video_library_items', table.schemaVersion),
    jsonbSizeCheck('video_library_items', table.tags, 'auxiliary'),
    jsonbGinIndex('video_library_items', table.tags),
  ],
);
