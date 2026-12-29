import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';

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
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_shares_user_created_idx').on(table.userId, table.createdAt),
    schemaVersionCheck('music_shares', table.schemaVersion),
    jsonbSizeCheck('music_shares', table.tracks, 'list'),
  ],
);
