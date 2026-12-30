import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { conversations } from '../../../packages/client/src/db/tables/conversations';
import { videoBookmarks } from '../../../packages/client/src/db/tables/video-bookmarks';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { conversationTrashKeysetPage } from '../../../packages/server/src/agent/conversation-trash-keyset-page';
import { decodeConversationTrashCursor } from '../../../packages/server/src/agent/decode-conversation-trash-cursor';
import { encodeConversationTrashCursor } from '../../../packages/server/src/agent/encode-conversation-trash-cursor';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { decodeVideoBookmarkCursor } from '../../../packages/server/src/video/decode-video-bookmark-cursor';
import { encodeVideoBookmarkCursor } from '../../../packages/server/src/video/encode-video-bookmark-cursor';
import { videoBookmarkKeysetPage } from '../../../packages/server/src/video/video-bookmark-keyset-page';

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
    const videoSource = read('packages/server/src/video-library.ts');
    expect(videoSource).toContain('decodeVideoBookmarkCursor(input.cursor)');
    expect(videoSource).toContain('gt(videoBookmarks.positionSec, cursor.positionSec)');
    expect(videoSource).toContain('gt(videoBookmarks.id, cursor.id)');
    expect(videoSource).toContain('.limit(limit + 1)');
    expect(videoSource).toContain('return videoBookmarkKeysetPage(rows, limit)');
    const trashSource = read('packages/server/src/agent/conversation-procedures.ts');
    expect(trashSource).toContain('decodeConversationTrashCursor(input?.cursor)');
    expect(trashSource).toContain('lt(conversations.deletedAt, new Date(cursor.deletedAt))');
    expect(trashSource).toContain('lt(conversations.id, cursor.id)');
    expect(trashSource).toContain('.limit(limit + 1)');
    expect(trashSource).toContain('items: page.items.map(serializeConversation)');
    // Retention purge still precedes the page read.
    expect(trashSource.indexOf('trashRetentionDaysForUser')).toBeLessThan(
      trashSource.indexOf('conversationTrashKeysetPage(rows, limit)'),
    );
  });

  test('client callers walk every page via fetchAllKeysetItems under the same keys', () => {
    const sidebar = read('packages/client/src/components/video/VideoLibrarySidebar.tsx');
    expect(sidebar).toContain('queryKey: trpc.video.bookmarks.queryKey({ path: currentPath })');
    expect(sidebar).toContain(
      'fetchAllKeysetItems((cursor) => client.video.bookmarks.query({ path: currentPath, cursor }))',
    );
    const playlist = read('packages/client/src/components/video/VideoPlaylistSection.tsx');
    expect(playlist).toContain(
      'queryKey: trpc.video.bookmarks.queryKey({ path: props.currentPath })',
    );
    expect(playlist).toContain('client.video.bookmarks.query({ path: props.currentPath, cursor })');
    const panel = read('packages/client/src/panels/AgentPanel.tsx');
    expect(panel).toContain('queryKey: trpc.agent.conversations.trash.queryKey()');
    expect(panel).toContain(
      'fetchAllKeysetItems((cursor) => client.agent.conversations.trash.query({ cursor }))',
    );
  });

  test('MCP classification: both lists are read queries', () => {
    expect(classifyTool('video.bookmarks', 'query')).toBe('read');
    expect(classifyTool('agent.conversations.trash', 'query')).toBe('read');
  });

  test('keyset indexes in schema, migration 0057, journal and snapshot chain', () => {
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
      'packages/server/src/db/migrations/0057_video-bookmarks-keyset-index.sql',
    );
    expect(migration).toContain(
      'CREATE INDEX "video_bookmarks_user_path_idx" ON "video_bookmarks" USING btree ("user_id","path","position_sec","id")',
    );
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries.at(-1)).toMatchObject({
      idx: 57,
      tag: '0057_video-bookmarks-keyset-index',
    });
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0057_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0056_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });
});
