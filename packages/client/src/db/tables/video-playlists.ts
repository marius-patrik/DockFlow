import { index, jsonb, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbGinIndex } from '../jsonb-gin-index';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

export const videoPlaylists = appSchema.table(
  'video_playlists',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    itemIds: jsonb('item_ids').notNull().default([]),
    smartRules: jsonb('smart_rules'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('video_playlists_uuid_id_idx').on(table.uuidId),
    index('video_playlists_workspace_idx').on(table.workspaceId, table.userId),
    index('video_playlists_user_updated_idx').on(table.userId, table.updatedAt),
    schemaVersionCheck('video_playlists', table.schemaVersion),
    jsonbSizeCheck('video_playlists', table.itemIds, 'list'),
    jsonbGinIndex('video_playlists', table.itemIds),
    jsonbSizeCheck('video_playlists', table.smartRules, 'auxiliary'),
  ],
);
