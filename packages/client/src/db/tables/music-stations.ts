import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** Internet radio stations per account (music slice 8): custom URLs and
 *  Radio Browser directory picks, with favourites + recent plays. */
export const musicStations = pgTable(
  'music_stations',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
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
  (table) => [
    uniqueIndex('music_stations_uuid_id_idx').on(table.uuidId),
    index('music_stations_user_idx').on(table.userId),
    uniqueIndex('music_stations_user_source_external_unique')
      .on(table.userId, table.source, table.externalId)
      .where(sql`${table.externalId} <> ''`),
    check('music_stations_source', sql`${table.source} in ('custom', 'radio-browser')`),
    check('music_stations_ranges', sql`${table.bitrate} >= 0 and ${table.playCount} >= 0`),
    index('music_stations_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('music_stations', table.workspaceId),
  ],
);
