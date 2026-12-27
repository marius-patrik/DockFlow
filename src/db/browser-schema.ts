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
import { user } from './auth-schema';

/**
 * Browser panel tables (owner-scoped; every query in src/server/browser.ts
 * filters by userId). Integration: re-export from src/db/schema.ts with
 * `export * from './browser-schema';` and run db:generate/db:push.
 * Private/incognito tabs never write history or session rows.
 */

export const browserHistory = pgTable(
  'browser_history',
  {
    id: serial('id').primaryKey(),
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
    index('browser_history_user_idx').on(table.userId, table.lastVisitedAt),
    index('browser_history_user_url_idx').on(table.userId, table.url),
  ],
);

export type BrowserHistoryRow = typeof browserHistory.$inferSelect;

export const browserBookmarks = pgTable(
  'browser_bookmarks',
  {
    id: serial('id').primaryKey(),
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
  (table) => [index('browser_bookmarks_user_idx').on(table.userId, table.sortOrder)],
);

export type BrowserBookmarkRow = typeof browserBookmarks.$inferSelect;

export const browserDownloads = pgTable(
  'browser_downloads',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    filename: text('filename').notNull(),
    /** Path relative to the project root, always under downloads/. */
    path: text('path').notNull(),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    /** 'downloading' | 'complete' | 'failed' */
    status: text('status').notNull().default('downloading'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [index('browser_downloads_user_idx').on(table.userId, table.createdAt)],
);

export type BrowserDownloadRow = typeof browserDownloads.$inferSelect;

/**
 * Saved browser session (open tabs) per user, for restore. `tabs` is an
 * opaque jsonb array of {id,url,title,private:false} — private tabs are
 * excluded by the client and re-filtered by the server.
 */
export const browserSessions = pgTable('browser_sessions', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  tabs: jsonb('tabs').notNull().default([]),
  restoreOnLaunch: boolean('restore_on_launch').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type BrowserSessionRow = typeof browserSessions.$inferSelect;
