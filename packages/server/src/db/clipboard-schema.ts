import { sql } from 'drizzle-orm';
import { boolean, check, index, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { appSchema } from './namespaces';
import { uuidv7ExpandColumn } from './uuidv7';

/**
 * Clipboard history, per user (owner-scoped; every query in
 * packages/server/src/clipboard.ts filters by userId). Integration: re-export from
 * packages/server/src/db/schema.ts and run db:push.
 *
 * `kind` is 'text' | 'html' | 'image' | 'files'. `text` holds the plain
 * text (or the file paths, one per line, for kind 'files'); `html` the
 * rich variant when captured; image bytes live in blob storage
 * (database.md §9) referenced by `imageBlobSha`, and `imageDataUrl`
 * is the legacy column the maintenance backfill drains into blobs.
 * `hash` dedupes repeat copies (re-copy bumps updatedAt instead
 * of inserting a duplicate). Pinned items survive pruning/clear.
 * Sensitive copies (keychain secrets, password fields) are never recorded
 * by the client, so they never reach this table.
 */
export const clipboardItems = appSchema.table(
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
    // Content-addressed blob reference for image copies (§9); plain
    // sha like file_versions/media_derivatives references, counted
    // by blob GC so a live copy is never collected.
    imageBlobSha: text('image_blob_sha'),
    preview: text('preview').notNull().default(''),
    source: text('source'),
    pinned: boolean('pinned').notNull().default(false),
    hash: text('hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('clipboard_items_uuid_id_idx').on(table.uuidId),
    // Trailing pinned/updated_at/id desc makes the pinned-first
    // keyset page (§22) an index-ordered scan with the tie-break
    // included, in the order the list already used.
    index('clipboard_items_user_idx').on(
      table.userId,
      table.pinned.desc(),
      table.updatedAt.desc(),
      table.id.desc(),
    ),
    uniqueIndex('clipboard_items_user_hash_unique').on(table.userId, table.hash),
    // Retention prune scans unpinned rows oldest-first, selecting id
    // only: partial + trailing id keeps it index-only (§6).
    index('clipboard_items_unpinned_prune_idx')
      .on(table.userId, table.updatedAt, table.id)
      .where(sql`${table.pinned} = false`),
    index('clipboard_items_image_blob_idx').on(table.imageBlobSha),
    check('clipboard_items_kind', sql`${table.kind} in ('text', 'html', 'image', 'files')`),
    check(
      'clipboard_items_image_blob_sha_hex',
      sql`${table.imageBlobSha} is null or ${table.imageBlobSha} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);
