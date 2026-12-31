import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { conversationTrashKeysetPage } from '../../../packages/server/src/agent/conversation-trash-keyset-page';
import { decodeConversationTrashCursor } from '../../../packages/server/src/agent/decode-conversation-trash-cursor';
import { encodeConversationTrashCursor } from '../../../packages/server/src/agent/encode-conversation-trash-cursor';
import { conversations } from '../../../packages/server/src/db/tables/conversations';
import { videoBookmarks } from '../../../packages/server/src/db/tables/video-bookmarks';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { decodeVideoBookmarkCursor } from '../../../packages/server/src/video/decode-video-bookmark-cursor';
import { encodeVideoBookmarkCursor } from '../../../packages/server/src/video/encode-video-bookmark-cursor';
import { videoBookmarkKeysetPage } from '../../../packages/server/src/video/video-bookmark-keyset-page';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * database.md §22: keyset pagination on the video bookmarks
 * list and the conversations trash list. Bookmarks page
 * `(position_sec, id)` asc (the position order they already
 * used), trash `(deleted_at, id)` desc (its existing order),
 * owner/file/trashed filters in the SQL WHERE before paging,
 * `{ items, nextCursor }` with a `limit + 1` probe. The
 * trash retention purge still runs before the page read.
 * The walks mirror the resume predicates; the same
 * scenarios run against real PostgreSQL in
 * db-wiring-smoke.ts.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

const structure = (rel: string) => tsStructure(read(rel));

/** Index just past a balanced scan from `start`: strings skipped,
 * brackets tracked; stops after the closing bracket that returns
 * depth to zero, or at a top-level comma when `stopAtComma`. */
function balancedEnd(
  text: string,
  start: number,
  initialDepth: number,
  stopAtComma: boolean,
): number {
  let depth = initialDepth;
  let quote = '';
  let i = start;
  while (i < text.length) {
    const ch = text[i] as string;
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0) return i + 1;
      if (depth < 0) return i;
    } else if (ch === ',' && stopAtComma && depth === 0) return i;
    i += 1;
  }
  return i;
}

/** Chained method calls (`limit(limit + 1)`, `orderBy(asc(x))`)
 * parsed with balanced parens and whitespace-normalised arguments;
 * tsStructure records free/member-chain calls, not query-builder
 * chains hanging off a previous call. */
function chainedCalls(rel: string): string[] {
  const text = read(rel);
  return [...text.matchAll(/\.([A-Za-z_$][\w$]*)\(/g)].map((match) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = balancedEnd(text, start, 1, false);
    return `${match[1]}(${text
      .slice(start, end - 1)
      .trim()
      .replace(/\s+/g, ' ')})`;
  });
}

/** Values assigned to an object property, whitespace-normalised. */
function propertyValues(rel: string, name: string): string[] {
  const text = read(rel);
  return [...text.matchAll(new RegExp(`\\b${name}:\\s*`, 'g'))].map((match) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = balancedEnd(text, start, 0, true);
    return text.slice(start, end).trim().replace(/\s+/g, ' ');
  });
}

/** SQL parsed into whitespace-normalised statements. */
function sqlStatements(sql: string): string[] {
  return sql
    .replace(/^--.*$/gm, '')
    .replaceAll('--> statement-breakpoint', '')
    .split(';')
    .map((statement) => statement.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

/** Call names in source order (imports carry no call parens). */
function callNames(rel: string): string[] {
  return [...read(rel).matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].map((match) => match[1] as string);
}

// Equal positions pin the id tie-break; the other account's
// row and another file's row show owner+file filtering
// happens before paging so pages stay full.
const bookmarks = [
  { id: 2, userId: 'me', path: 'a.mkv', positionSec: 60 },
  { id: 1, userId: 'me', path: 'a.mkv', positionSec: 30 },
  { id: 3, userId: 'me', path: 'a.mkv', positionSec: 30 },
  { id: 4, userId: 'me', path: 'a.mkv', positionSec: 90 },
  { id: 5, userId: 'me', path: 'a.mkv', positionSec: 30 },
  { id: 6, userId: 'other', path: 'a.mkv', positionSec: 30 },
  { id: 7, userId: 'me', path: 'b.mkv', positionSec: 10 },
];

function fetchBookmarks(cursor: string | undefined, limit: number) {
  const decoded = decodeVideoBookmarkCursor(cursor);
  const visible = bookmarks
    .filter((row) => row.userId === 'me' && row.path === 'a.mkv')
    .sort((a, b) => a.positionSec - b.positionSec || a.id - b.id)
    .filter(
      (row) =>
        !decoded ||
        row.positionSec > decoded.positionSec ||
        (row.positionSec === decoded.positionSec && row.id > decoded.id),
    );
  return videoBookmarkKeysetPage(visible.slice(0, limit + 1), limit);
}

const at = (iso: string) => new Date(iso);
const trashed = [
  { id: 1, userId: 'me', deletedAt: at('2026-12-30T10:00:00Z') },
  { id: 2, userId: 'me', deletedAt: at('2026-12-30T12:00:00Z') },
  { id: 3, userId: 'me', deletedAt: at('2026-12-30T12:00:00Z') },
  { id: 4, userId: 'me', deletedAt: at('2026-12-30T09:00:00Z') },
  { id: 5, userId: 'other', deletedAt: at('2026-12-30T13:00:00Z') },
  { id: 6, userId: 'me', deletedAt: null },
];

function fetchTrash(cursor: string | undefined, limit: number) {
  const decoded = decodeConversationTrashCursor(cursor);
  const visible = trashed
    .filter(
      (row): row is { id: number; userId: string; deletedAt: Date } =>
        row.userId === 'me' && row.deletedAt !== null,
    )
    .sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime() || b.id - a.id)
    .filter(
      (row) =>
        !decoded ||
        row.deletedAt.toISOString() < decoded.deletedAt ||
        (row.deletedAt.toISOString() === decoded.deletedAt && row.id < decoded.id),
    );
  return conversationTrashKeysetPage(visible.slice(0, limit + 1), limit);
}

describe('video bookmarks + conversations trash keyset pagination (§22)', () => {
  test('bookmarks order is position asc, id asc, owner+file scoped before paging', async () => {
    expect(fetchBookmarks(undefined, 3).items.map((row) => row.id)).toEqual([1, 3, 5]);
    const all = await fetchAllKeysetItems(async (cursor) => fetchBookmarks(cursor, 2));
    expect(all.map((row) => row.id)).toEqual([1, 3, 5, 2, 4]);
    expect(new Set(all.map((row) => row.id)).size).toBe(all.length);
  });

  test('trash order is (deleted_at, id) desc, owner+trashed scoped before paging', async () => {
    const all = await fetchAllKeysetItems(async (cursor) => fetchTrash(cursor, 2));
    expect(all.map((row) => row.id)).toEqual([3, 2, 1, 4]);
    expect(new Set(all.map((row) => row.id)).size).toBe(all.length);
  });

  test('exact page-size boundary and empty/end pages close with null cursor', () => {
    expect(fetchBookmarks(undefined, 5).nextCursor).toBeNull();
    expect(fetchTrash(undefined, 4).nextCursor).toBeNull();
    expect(videoBookmarkKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    expect(conversationTrashKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    expect(fetchBookmarks(encodeVideoBookmarkCursor({ positionSec: 90, id: 4 }), 3)).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(
      fetchTrash(
        encodeConversationTrashCursor({ deletedAt: '2026-12-30T09:00:00.000Z', id: 4 }),
        3,
      ),
    ).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors fail closed for both families', () => {
    expect(decodeVideoBookmarkCursor(undefined)).toBeNull();
    expect(decodeConversationTrashCursor(undefined)).toBeNull();
    const bad = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    for (const cursor of [
      'not-a-cursor!!',
      bad({ positionSec: 30 }),
      bad({ positionSec: -1, id: 1 }),
      bad({ positionSec: 1.5, id: 1 }),
      bad({ positionSec: 30, id: 0 }),
      bad({ positionSec: '30', id: 1 }),
    ]) {
      expect(() => decodeVideoBookmarkCursor(cursor)).toThrow('Invalid pagination cursor');
    }
    for (const cursor of [
      'not-a-cursor!!',
      bad({ deletedAt: 'nope', id: 1 }),
      bad({ deletedAt: '2026-12-30T10:00:00.000Z' }),
      bad({ deletedAt: '2026-12-30T10:00:00.000Z', id: 0 }),
      bad({ deletedAt: '2026-12-30T10:00:00.000Z', id: '1' }),
    ]) {
      expect(() => decodeConversationTrashCursor(cursor)).toThrow('Invalid pagination cursor');
    }
  });

  test('procedures page through the shared shape with limit + 1, purge preserved', () => {
    const videoPath = 'packages/server/src/video-library.ts';
    const video = structure(videoPath);
    expect(video.callArgs).toContain('requireTupleCursor(input.cursor)');
    expect(video.calls).toContain('sortedKeysetPage');
    expect(video.callArgs).toContain('asc(videoBookmarks.positionSec)');
    expect(video.callArgs).toContain('asc(videoBookmarks.id)');
    expect(chainedCalls(videoPath)).toContain(
      'orderBy(asc(videoBookmarks.positionSec), asc(videoBookmarks.id))',
    );
    expect(propertyValues(videoPath, 'limit')).toContain('input.limit ?? 50');
    expect(propertyValues(videoPath, 'direction')).toContain("'asc'");
    expect(propertyValues(videoPath, 'cursor')).toContain('requireTupleCursor(input.cursor)');
    const trashPath = 'packages/server/src/agent/conversation-procedures.ts';
    const trash = structure(trashPath);
    expect(trash.callArgs).toContain('requireKeysetCursor(input?.cursor)');
    expect(trash.callArgs).toContain('lt(conversations.deletedAt, new Date(cursor.createdAt))');
    expect(trash.callArgs).toContain('lt(conversations.id, Number(cursor.id))');
    expect(trash.callArgs).toContain('desc(conversations.deletedAt)');
    expect(trash.callArgs).toContain('desc(conversations.id)');
    expect(trash.callArgs).toContain(
      'keysetPage(rows, limit, (row) =>({ createdAt :(row.deletedAt as Date).toISOString(), id : String(row.id), }))',
    );
    expect(chainedCalls(trashPath)).toContain('limit(limit + 1)');
    expect(chainedCalls(trashPath)).toContain(
      'orderBy(desc(conversations.deletedAt), desc(conversations.id))',
    );
    expect(propertyValues(trashPath, 'items')).toContain('page.items.map(serializeConversation)');
    // Retention purge still precedes the page read: the purge call
    // comes before the trash keysetPage call in call order, and
    // the delete it drives is scoped to trashed rows past cutoff.
    expect(trash.callArgs).toContain('trashRetentionDaysForUser(ctx.session.user.id)');
    expect(trash.callArgs).toContain('lt(conversations.deletedAt, cutoff)');
    const names = callNames(trashPath);
    expect(names.indexOf('trashRetentionDaysForUser')).toBeLessThan(names.indexOf('keysetPage'));
  });

  test('client callers walk every page via fetchAllKeysetPages under the same keys', () => {
    const sidebarPath = 'packages/client/src/components/video/VideoLibrarySidebar.tsx';
    const sidebar = structure(sidebarPath);
    expect(sidebar.imports).toContain('../../lib/fetch-all-keyset-pages:fetchAllKeysetPages');
    expect(propertyValues(sidebarPath, 'queryKey')).toContain(
      'trpc.video.bookmarks.queryKey({ path: currentPath })',
    );
    expect(sidebar.callArgs).toContain(
      'fetchAllKeysetPages((cursor) => client.video.bookmarks.query({ path : currentPath, limit : 50, ...(cursor ? { cursor } : { }), }),)',
    );
    const playlistPath = 'packages/client/src/components/video/VideoPlaylistSection.tsx';
    const playlist = structure(playlistPath);
    expect(playlist.imports).toContain('../../lib/fetch-all-keyset-pages:fetchAllKeysetPages');
    expect(propertyValues(playlistPath, 'queryKey')).toContain(
      'trpc.video.bookmarks.queryKey({ path: props.currentPath })',
    );
    expect(playlist.callArgs).toContain(
      'client.video.bookmarks.query({ path : props.currentPath, limit : 50, ...(cursor ? { cursor } : { }), })',
    );
    expect(playlist.callArgs).toContain(
      'fetchAllKeysetPages((cursor) => client.video.bookmarks.query({ path : props.currentPath, limit : 50, ...(cursor ? { cursor } : { }), }),)',
    );
    const panelPath = 'plugins/agent/components/AgentPanel.tsx';
    const panel = structure(panelPath);
    expect(panel.imports).toContain('@dockflow/lib/fetch-all-keyset-pages:fetchAllKeysetPages');
    expect(propertyValues(panelPath, 'queryKey')).toContain(
      'trpc.agent.conversations.trash.queryKey()',
    );
    expect(panel.callArgs).toContain(
      'fetchAllKeysetPages((cursor) => client.agent.conversations.trash.query({ limit : 50, ...(cursor ? { cursor } : { }) }),)',
    );
  });

  test('MCP classification: both lists are read queries', () => {
    expect(classifyTool('video.bookmarks', 'query')).toBe('read');
    expect(classifyTool('agent.conversations.trash', 'query')).toBe('read');
  });

  test('keyset indexes in schema, migration 0063, journal and snapshot chain', () => {
    const columnsOf = (table: never, name: string) =>
      getTableConfig(table)
        .indexes.find((entry) => entry.config.name === name)
        ?.config.columns.map((column) => (column as { name: string }).name);
    expect(columnsOf(videoBookmarks as never, 'video_bookmarks_user_path_idx')).toEqual([
      'user_id',
      'path',
      'position_sec',
      'id',
    ]);
    // Trash rides the existing partial index, scanned backwards.
    expect(columnsOf(conversations as never, 'conversations_user_trash_idx')).toEqual([
      'user_id',
      'deleted_at',
      'id',
    ]);
    const migration = read(
      'packages/server/src/db/migrations/0063_video-bookmarks-keyset-index.sql',
    );
    expect(sqlStatements(migration)).toEqual([
      'DROP INDEX IF EXISTS "video_bookmarks_user_path_idx"',
      'CREATE INDEX IF NOT EXISTS "video_bookmarks_user_path_idx" ON "video_bookmarks" USING btree ("user_id","path","position_sec","id")',
    ]);
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(
      journal.entries.find((entry) => entry.tag === '0063_video-bookmarks-keyset-index'),
    ).toMatchObject({ idx: 63 });
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0063_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0062_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });
});
