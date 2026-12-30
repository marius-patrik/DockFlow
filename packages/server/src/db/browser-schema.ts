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
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { appSchema } from './namespaces';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { uuidv7ExpandColumn } from './uuidv7';

/**
 * Browser panel tables (owner-scoped; every query in packages/server/src/browser.ts
 * filters by userId). Integration: re-export from packages/server/src/db/schema.ts with
 * `export * from './browser-schema';` and run db:generate/db:push.
 * Private/incognito tabs never write history or session rows.
 */

export const browserHistory = appSchema.table(
  'browser_history',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    title: text('title').notNull().default(''),
    faviconUrl: text('favicon_url'),
    visitCount: integer('visit_count').notNull().default(1),
    lastVisitedAt: timestamp('last_visited_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('browser_history_uuid_id_idx').on(table.uuidId),
    // Trailing id makes the retention-prune select (id, last_visited_at)
    // index-only (§6 covering).
    index('browser_history_user_idx').on(table.userId, table.lastVisitedAt, table.id),
    uniqueIndex('browser_history_user_url_unique').on(table.userId, table.url),
    check('browser_history_visit_count_positive', sql`${table.visitCount} >= 1`),
  ],
);

export const browserBookmarks = appSchema.table(
  'browser_bookmarks',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    title: text('title').notNull().default(''),
    faviconUrl: text('favicon_url'),
    folder: text('folder').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('browser_bookmarks_uuid_id_idx').on(table.uuidId),
    // Trailing id desc makes the (sort_order asc, id desc)
    // keyset page (§22) an index-ordered scan with the
    // tie-break included, in the order the list already used.
    index('browser_bookmarks_user_idx').on(table.userId, table.sortOrder, table.id.desc()),
  ],
);

export const browserDownloads = appSchema.table(
  'browser_downloads',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    filename: text('filename').notNull(),
    /** Path relative to the project root, always under downloads/. */
    path: text('path').notNull(),
    mimeType: text('mime_type'),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    /** 'downloading' | 'complete' | 'failed' */
    status: text('status').notNull().default('downloading'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('browser_downloads_uuid_id_idx').on(table.uuidId),
    // Trailing id makes the (created_at, id) keyset page (§22)
    // an index-ordered scan with the tie-break included.
    index('browser_downloads_user_idx').on(table.userId, table.createdAt, table.id),
    check(
      'browser_downloads_size_bytes_nonneg',
      sql`${table.sizeBytes} is null or ${table.sizeBytes} >= 0`,
    ),
    check(
      'browser_downloads_status',
      sql`${table.status} in ('downloading', 'complete', 'failed')`,
    ),
    check(
      'browser_downloads_completed_after_created',
      sql`${table.completedAt} is null or ${table.completedAt} >= ${table.createdAt}`,
    ),
  ],
);

/**
 * Saved browser session (open tabs) per user, for restore. `tabs` is an
 * opaque jsonb array of {id,url,title,private:false} — private tabs are
 * excluded by the client and re-filtered by the server.
 */
export const browserSessions = appSchema.table(
  'browser_sessions',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    tabs: jsonb('tabs').notNull().default([]),
    restoreOnLaunch: boolean('restore_on_launch').notNull().default(true),
    schemaVersion: schemaVersionColumn(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    schemaVersionCheck('browser_sessions', table.schemaVersion),
    jsonbSizeCheck('browser_sessions', table.tabs, 'metadata'),
  ],
);
