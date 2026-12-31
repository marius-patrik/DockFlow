import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';

/** Music share links (music slice 17): a snapshot of track/album/
 *  playlist metadata behind an unguessable token. Audio bytes are
 *  never copied by a share; saving a share copies metadata only. */
export const musicShares = appSchema.table(
  'music_shares',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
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
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_shares_uuid_id_idx').on(table.uuidId),
    index('music_shares_user_created_idx').on(table.userId, table.createdAt),
    index('music_shares_live_idx')
      .on(table.userId, table.createdAt)
      .where(sql`${table.revoked} = false`),
    check('music_shares_kind', sql`${table.kind} in ('track', 'album', 'playlist')`),
    check('music_shares_visibility', sql`${table.visibility} in ('link', 'public')`),
    schemaVersionCheck('music_shares', table.schemaVersion),
    jsonbSizeCheck('music_shares', table.tracks, 'list'),
  ],
);
