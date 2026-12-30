import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { keychainItems, keychainShares } from '../../../packages/client/src/db/keychain-schema';
import { pdfAnnotations } from '../../../packages/client/src/db/pdf-schema';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { decodeKeychainItemCursor } from '../../../packages/server/src/decode-keychain-item-cursor';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { decodePdfAnnotationCursor } from '../../../packages/server/src/decode-pdf-annotation-cursor';
import { encodeKeychainItemCursor } from '../../../packages/server/src/encode-keychain-item-cursor';
import { encodeKeysetCursor } from '../../../packages/server/src/encode-keyset-cursor';
import { encodePdfAnnotationCursor } from '../../../packages/server/src/encode-pdf-annotation-cursor';
import { keychainItemKeysetPage } from '../../../packages/server/src/keychain-item-keyset-page';
import { keychainShareKeysetPage } from '../../../packages/server/src/keychain-share-keyset-page';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { pdfAnnotationKeysetPage } from '../../../packages/server/src/pdf-annotation-keyset-page';

/**
 * database.md §22: keyset pagination on the keychain items,
 * keychain shares and pdf annotations lists. Items page
 * `(title, id)` asc (the title order they already used),
 * shares `(created_at, id)` desc and annotations
 * `(page, created_at, id)` asc, owner/item/file filters in
 * the SQL WHERE before paging, `{ items, nextCursor }` with
 * a `limit + 1` probe. List shapes keep their redaction:
 * items carry ciphertext only, shares carry neither token
 * hash nor ciphertext. The walks mirror the resume
 * predicates; the same scenarios run against real PostgreSQL
 * in db-wiring-smoke.ts.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

// Equal titles pin the id tie-break; the other account's row
// and a trashed row (listed, as before) show owner filtering
// happens before paging so pages stay full.
const items = [
  { id: 'i2', userId: 'me', title: 'beta', trashed: false },
  { id: 'i1', userId: 'me', title: 'alpha', trashed: false },
  { id: 'i3', userId: 'me', title: 'alpha', trashed: true },
  { id: 'i4', userId: 'me', title: 'gamma', trashed: false },
  { id: 'i5', userId: 'me', title: 'alpha', trashed: false },
  { id: 'i6', userId: 'other', title: 'alpha', trashed: false },
];

function fetchItems(cursor: string | undefined, limit: number) {
  const decoded = decodeKeychainItemCursor(cursor);
  const visible = items
    .filter((row) => row.userId === 'me')
    .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : a.id < b.id ? -1 : 1))
    .filter(
      (row) =>
        !decoded ||
        row.title > decoded.title ||
        (row.title === decoded.title && row.id > decoded.id),
    );
  return keychainItemKeysetPage(visible.slice(0, limit + 1), limit);
}

const at = (iso: string) => new Date(iso);
const shares = [
  { id: 's1', userId: 'me', itemId: 'i1', createdAt: at('2026-12-30T10:00:00Z') },
  { id: 's2', userId: 'me', itemId: 'i1', createdAt: at('2026-12-30T12:00:00Z') },
  { id: 's3', userId: 'me', itemId: 'i2', createdAt: at('2026-12-30T12:00:00Z') },
  { id: 's4', userId: 'me', itemId: 'i1', createdAt: at('2026-12-30T09:00:00Z') },
  { id: 's5', userId: 'other', itemId: 'i1', createdAt: at('2026-12-30T13:00:00Z') },
];

function fetchShares(cursor: string | undefined, limit: number, itemId?: string) {
  const decoded = cursor ? decodeKeysetCursor(cursor) : null;
  const visible = shares
    .filter((row) => row.userId === 'me' && (!itemId || row.itemId === itemId))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
    .filter(
      (row) =>
        !decoded ||
        row.createdAt.toISOString() < decoded.createdAt ||
        (row.createdAt.toISOString() === decoded.createdAt && row.id < decoded.id),
    );
  return keychainShareKeysetPage(visible.slice(0, limit + 1), limit);
}

const annotations = [
  { id: 1, userId: 'me', fileKey: 'a.pdf', page: 2, createdAt: at('2026-12-30T10:00:00Z') },
  { id: 2, userId: 'me', fileKey: 'a.pdf', page: 1, createdAt: at('2026-12-30T11:00:00Z') },
  { id: 3, userId: 'me', fileKey: 'a.pdf', page: 1, createdAt: at('2026-12-30T11:00:00Z') },
  { id: 4, userId: 'me', fileKey: 'a.pdf', page: 1, createdAt: at('2026-12-30T09:00:00Z') },
  { id: 5, userId: 'me', fileKey: 'b.pdf', page: 1, createdAt: at('2026-12-30T08:00:00Z') },
  { id: 6, userId: 'other', fileKey: 'a.pdf', page: 1, createdAt: at('2026-12-30T07:00:00Z') },
];

function fetchAnnotations(cursor: string | undefined, limit: number) {
  const decoded = decodePdfAnnotationCursor(cursor);
  const visible = annotations
    .filter((row) => row.userId === 'me' && row.fileKey === 'a.pdf')
    .sort((a, b) => a.page - b.page || a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id)
    .filter(
      (row) =>
        !decoded ||
        row.page > decoded.page ||
        (row.page === decoded.page && row.createdAt.toISOString() > decoded.createdAt) ||
        (row.page === decoded.page &&
          row.createdAt.toISOString() === decoded.createdAt &&
          row.id > decoded.id),
    );
  return pdfAnnotationKeysetPage(visible.slice(0, limit + 1), limit);
}

describe('keychain + pdf keyset pagination (§22)', () => {
  test('items order is title asc, id asc, owner-scoped before paging, trash listed', async () => {
    expect(fetchItems(undefined, 3).items.map((row) => row.id)).toEqual(['i1', 'i3', 'i5']);
    const all = await fetchAllKeysetItems(async (cursor) => fetchItems(cursor, 2));
    expect(all.map((row) => row.id)).toEqual(['i1', 'i3', 'i5', 'i2', 'i4']);
    expect(new Set(all.map((row) => row.id)).size).toBe(all.length);
  });

  test('shares order is (created_at, id) desc, item filter before paging', async () => {
    const all = await fetchAllKeysetItems(async (cursor) => fetchShares(cursor, 2));
    expect(all.map((row) => row.id)).toEqual(['s3', 's2', 's1', 's4']);
    const forItem = await fetchAllKeysetItems(async (cursor) => fetchShares(cursor, 1, 'i1'));
    expect(forItem.map((row) => row.id)).toEqual(['s2', 's1', 's4']);
  });

  test('annotations order is (page, created_at, id) asc, file+owner before paging', async () => {
    const all = await fetchAllKeysetItems(async (cursor) => fetchAnnotations(cursor, 2));
    expect(all.map((row) => row.id)).toEqual([4, 2, 3, 1]);
    expect(new Set(all.map((row) => row.id)).size).toBe(all.length);
  });

  test('exact page-size boundary and empty/end pages close with null cursor', () => {
    expect(fetchItems(undefined, 5).nextCursor).toBeNull();
    expect(fetchShares(undefined, 4).nextCursor).toBeNull();
    expect(fetchAnnotations(undefined, 4).nextCursor).toBeNull();
    expect(keychainItemKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    expect(keychainShareKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    expect(pdfAnnotationKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    expect(fetchItems(encodeKeychainItemCursor({ title: 'gamma', id: 'i4' }), 3)).toEqual({
      items: [],
      nextCursor: null,
    });
    expect(
      fetchShares(encodeKeysetCursor({ createdAt: '2026-12-30T09:00:00.000Z', id: 's4' }), 3),
    ).toEqual({ items: [], nextCursor: null });
    expect(
      fetchAnnotations(
        encodePdfAnnotationCursor({ page: 2, createdAt: '2026-12-30T10:00:00.000Z', id: 1 }),
        3,
      ),
    ).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors fail closed for all three families', () => {
    expect(decodeKeychainItemCursor(undefined)).toBeNull();
    expect(decodePdfAnnotationCursor(undefined)).toBeNull();
    const bad = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    for (const cursor of [
      'not-a-cursor!!',
      bad({ title: 'alpha' }),
      bad({ title: 1, id: 'i1' }),
      bad({ title: 'alpha', id: '' }),
      bad({ title: 'x'.repeat(501), id: 'i1' }),
    ]) {
      expect(() => decodeKeychainItemCursor(cursor)).toThrow('Invalid pagination cursor');
    }
    for (const cursor of [
      'not-a-cursor!!',
      bad({ createdAt: 'nope', id: 's1' }),
      bad({ createdAt: '2026-12-30T10:00:00.000Z' }),
    ]) {
      expect(() => decodeKeysetCursor(cursor)).toThrow('Invalid pagination cursor');
    }
    for (const cursor of [
      'not-a-cursor!!',
      bad({ page: -1, createdAt: '2026-12-30T10:00:00.000Z', id: 1 }),
      bad({ page: 1, createdAt: 'nope', id: 1 }),
      bad({ page: 1, createdAt: '2026-12-30T10:00:00.000Z', id: 0 }),
      bad({ page: 1.5, createdAt: '2026-12-30T10:00:00.000Z', id: 1 }),
    ]) {
      expect(() => decodePdfAnnotationCursor(cursor)).toThrow('Invalid pagination cursor');
    }
  });

  test('procedures page through the shared shape with limit + 1 and keep redaction', () => {
    const itemSource = read('packages/server/src/keychain/item-procedures.ts');
    expect(itemSource).toContain('decodeKeychainItemCursor(input?.cursor)');
    expect(itemSource).toContain('gt(keychainItems.title, cursor.title)');
    expect(itemSource).toContain('gt(keychainItems.id, cursor.id)');
    expect(itemSource).toContain('.limit(limit + 1)');
    expect(itemSource).toContain('items: page.items.map(itemToClient)');
    const shareSource = read('packages/server/src/keychain/share-procedures.ts');
    expect(shareSource).toContain('decodeKeysetCursor(input.cursor)');
    expect(shareSource).toContain('lt(keychainShares.createdAt, new Date(cursor.createdAt))');
    expect(shareSource).toContain('lt(keychainShares.id, cursor.id)');
    expect(shareSource).toContain('.limit(limit + 1)');
    expect(shareSource).toContain('items: page.items.map(shareToClient)');
    const pdfSource = read('packages/server/src/pdf/annotation-procedures.ts');
    expect(pdfSource).toContain('decodePdfAnnotationCursor(input.cursor)');
    expect(pdfSource).toContain('gt(pdfAnnotations.page, cursor.page)');
    expect(pdfSource).toContain('gt(pdfAnnotations.id, cursor.id)');
    expect(pdfSource).toContain('.limit(limit + 1)');
    expect(pdfSource).toContain('items: page.items.map(annotationToClient)');
  });

  test('panel callers walk every page via fetchAllKeysetItems', () => {
    const panel = read('packages/client/src/panels/KeychainPanel/use-keychain-panel.tsx');
    expect(panel).toContain(
      'fetchAllKeysetItems((cursor) => client.keychain.items.list.query({ cursor }))',
    );
    expect(panel).toContain(
      'fetchAllKeysetItems((cursor) => client.keychain.shares.list.query({ cursor }))',
    );
    const viewer = read('packages/client/src/store/register-document-host.ts');
    expect(viewer).toContain('fetchAllKeysetItems((cursor) =>');
    expect(viewer).toContain(
      'client.pdf.annotations.list.query({ fileKey: input.fileKey, cursor })',
    );
  });

  test('MCP classification: keychain stays gated, pdf annotations read', () => {
    expect(classifyTool('keychain.items.list', 'query')).toBe('gated');
    expect(classifyTool('keychain.shares.list', 'query')).toBe('gated');
    expect(classifyTool('pdf.annotations.list', 'query')).toBe('read');
  });

  test('keyset indexes in schema, migration 0058, journal and snapshot chain', () => {
    const columnsOf = (table: never, name: string) =>
      getTableConfig(table)
        .indexes.find((entry) => entry.config.name === name)
        ?.config.columns.map((column) => (column as { name: string }).name);
    expect(columnsOf(keychainItems as never, 'keychain_items_user_idx')).toEqual([
      'user_id',
      'title',
      'id',
    ]);
    expect(columnsOf(keychainShares as never, 'keychain_shares_user_idx')).toEqual([
      'user_id',
      'created_at',
      'id',
    ]);
    expect(columnsOf(pdfAnnotations as never, 'pdf_annotations_user_file_idx')).toEqual([
      'user_id',
      'file_key',
      'page',
      'created_at',
      'id',
    ]);
    const migration = read(
      'packages/server/src/db/migrations/0058_keychain-pdf-keyset-indexes.sql',
    );
    expect(migration).toContain(
      'CREATE INDEX "keychain_items_user_idx" ON "keychain_items" USING btree ("user_id","title","id")',
    );
    expect(migration).toContain(
      'CREATE INDEX "keychain_shares_user_idx" ON "keychain_shares" USING btree ("user_id","created_at" DESC,"id" DESC)',
    );
    expect(migration).toContain(
      'CREATE INDEX "pdf_annotations_user_file_idx" ON "pdf_annotations" USING btree ("user_id","file_key","page","created_at","id")',
    );
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries.find((entry) => entry.idx === 58)).toMatchObject({
      idx: 58,
      tag: '0058_keychain-pdf-keyset-indexes',
    });
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0058_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0057_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });
});
