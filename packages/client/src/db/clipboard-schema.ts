import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { uuidv7ExpandColumn } from './uuidv7';

/**
 * Clipboard history, per user (owner-scoped; every query in
 * packages/server/src/clipboard.ts filters by userId). Integration: re-export from
 * packages/client/src/db/schema.ts and run db:push.
 *
 * `kind` is 'text' | 'html' | 'image' | 'files'. `text` holds the plain
 * text (or the file paths, one per line, for kind 'files'); `html` the
 * rich variant when captured; `imageDataUrl` a capped data: URL for
 * images. `hash` dedupes repeat copies (re-copy bumps updatedAt instead
 * of inserting a duplicate). Pinned items survive pruning/clear.
 * Sensitive copies (keychain secrets, password fields) are never recorded
 * by the client, so they never reach this table.
 */
export const clipboardItems = pgTable(
  'clipboard_items',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('text'),
    text: text('text'),
    html: text('html'),
    imageDataUrl: text('image_data_url'),
    preview: text('preview').notNull().default(''),
    source: text('source'),
    pinned: boolean('pinned').notNull().default(false),
    hash: text('hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('clipboard_items_uuid_id_idx').on(table.uuidId),
    index('clipboard_items_user_idx').on(table.userId, table.updatedAt),
    uniqueIndex('clipboard_items_user_hash_unique').on(table.userId, table.hash),
    // Retention prune scans unpinned rows oldest-first, selecting id
    // only: partial + trailing id keeps it index-only (§6).
    index('clipboard_items_unpinned_prune_idx')
      .on(table.userId, table.updatedAt, table.id)
      .where(sql`${table.pinned} = false`),
    check('clipboard_items_kind', sql`${table.kind} in ('text', 'html', 'image', 'files')`),
  ],
);
