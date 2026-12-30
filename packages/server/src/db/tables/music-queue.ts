import { boolean, index, integer, jsonb, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { workspaceIdColumn } from '../workspace-id-column';

/** Persisted playback queue per account (music slice 2): item snapshots
 * (trackId + title/artist/artwork/url) so catalogue previews queue too. */
export const musicQueue = appSchema.table(
  'music_queue',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    items: jsonb('items').notNull().default([]),
    currentIndex: integer('current_index').notNull().default(-1),
    contextLabel: text('context_label').notNull().default(''),
    shuffle: boolean('shuffle').notNull().default(false),
    repeat: text('repeat').notNull().default('off'),
    schemaVersion: schemaVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('music_queue_workspace_idx').on(table.workspaceId, table.userId),
    schemaVersionCheck('music_queue', table.schemaVersion),
    jsonbSizeCheck('music_queue', table.items, 'list'),
  ],
);
