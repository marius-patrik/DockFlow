import { sql } from 'drizzle-orm';
import {
  check,
  index,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbGinIndex } from '../jsonb-gin-index';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

export const musicPlaylists = pgTable(
  'music_playlists',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    trackIds: jsonb('track_ids').notNull().default([]),
    /** manual = stored trackIds; smart = rules evaluated live (slice 5). */
    kind: text('kind').notNull().default('manual'),
    rules: jsonb('rules'),
    /** Playlist depth (slice 37): description, cover, folder, pinned,
     *  visibility, trash, collaborators, version history, activity —
     *  junk-repaired by normalizePlaylistDetails. */
    details: jsonb('details').notNull().default({}),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_playlists_uuid_id_idx').on(table.uuidId),
    index('music_playlists_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('music_playlists', table.workspaceId),
    index('music_playlists_user_updated_idx').on(table.userId, table.updatedAt),
    index('music_playlists_user_kind_updated_idx').on(table.userId, table.kind, table.updatedAt),
    check('music_playlists_kind', sql`${table.kind} in ('manual', 'smart')`),
    schemaVersionCheck('music_playlists', table.schemaVersion),
    jsonbSizeCheck('music_playlists', table.trackIds, 'list'),
    jsonbGinIndex('music_playlists', table.trackIds),
    jsonbSizeCheck('music_playlists', table.rules, 'auxiliary'),
    jsonbSizeCheck('music_playlists', table.details, 'list'),
  ],
);
