import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { keychainItems, keychainShares } from '../../../packages/server/src/db/keychain-schema';
import { pdfAnnotations } from '../../../packages/server/src/db/pdf-schema';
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
import { tsStructure } from '../../scripts/ts-structure';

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
    const itemPath = 'packages/server/src/keychain/item-procedures.ts';
    const items = structure(itemPath);
    expect(items.callArgs).toContain('decodeKeychainItemCursor(input?.cursor)');
    expect(items.callArgs).toContain('gt(keychainItems.title, cursor.title)');
    expect(items.callArgs).toContain('gt(keychainItems.id, cursor.id)');
    expect(items.callArgs).toContain('asc(keychainItems.title)');
    expect(items.callArgs).toContain('asc(keychainItems.id)');
    expect(items.callArgs).toContain('keychainItemKeysetPage(rows, limit)');
    expect(chainedCalls(itemPath)).toContain('limit(limit + 1)');
    expect(chainedCalls(itemPath)).toContain(
      'orderBy(asc(keychainItems.title), asc(keychainItems.id))',
    );
    expect(propertyValues(itemPath, 'items')).toContain('page.items.map(itemToClient)');
    const sharePath = 'packages/server/src/keychain/share-procedures.ts';
    const shares = structure(sharePath);
    expect(shares.callArgs).toContain('requireKeysetCursor(input?.cursor)');
    expect(shares.callArgs).toContain('lt(keychainShares.createdAt, new Date(cursor.createdAt))');
    expect(shares.callArgs).toContain('lt(keychainShares.id, cursor.id)');
    expect(shares.callArgs).toContain('desc(keychainShares.createdAt)');
    expect(shares.callArgs).toContain('desc(keychainShares.id)');
    expect(shares.callArgs).toContain(
      'keysetPage(rows, limit, (row) =>({ createdAt : row.createdAt.toISOString(), id : row.id, }))',
    );
    expect(chainedCalls(sharePath)).toContain('limit(limit + 1)');
    expect(chainedCalls(sharePath)).toContain(
      'orderBy(desc(keychainShares.createdAt), desc(keychainShares.id))',
    );
    expect(propertyValues(sharePath, 'items')).toContain('page.items.map(shareToClient)');
    const pdfPath = 'packages/server/src/pdf/annotation-procedures.ts';
    const pdf = structure(pdfPath);
    expect(pdf.callArgs).toContain('decodePdfAnnotationCursor(input.cursor)');
    expect(pdf.callArgs).toContain('gt(pdfAnnotations.page, cursor.page)');
    expect(pdf.callArgs).toContain('gt(pdfAnnotations.createdAt, new Date(cursor.createdAt))');
    expect(pdf.callArgs).toContain('gt(pdfAnnotations.id, cursor.id)');
    expect(pdf.callArgs).toContain('asc(pdfAnnotations.page)');
    expect(pdf.callArgs).toContain('asc(pdfAnnotations.createdAt)');
    expect(pdf.callArgs).toContain('asc(pdfAnnotations.id)');
    expect(pdf.callArgs).toContain('pdfAnnotationKeysetPage(rows, limit)');
    expect(chainedCalls(pdfPath)).toContain('limit(limit + 1)');
    expect(chainedCalls(pdfPath)).toContain(
      'orderBy(asc(pdfAnnotations.page), asc(pdfAnnotations.createdAt), asc(pdfAnnotations.id))',
    );
    expect(propertyValues(pdfPath, 'items')).toContain('page.items.map(annotationToClient)');
  });

  test('panel callers walk every page via fetchAllKeysetPages', () => {
    const panel = structure('plugins/keychain/components/use-keychain-panel.tsx');
    expect(panel.imports).toContain('@/lib/fetch-all-keyset-pages:fetchAllKeysetPages');
    expect(panel.callArgs).toContain(
      'client.keychain.items.list.query(cursor ? { cursor } : undefined)',
    );
    expect(panel.callArgs).toContain(
      'fetchAllKeysetPages((cursor) => client.keychain.items.list.query(cursor ? { cursor } : undefined),)',
    );
    const viewer = structure('packages/client/src/store/register-document-host.ts');
    expect(viewer.imports).toContain('@/lib/fetch-all-keyset-items:fetchAllKeysetItems');
    expect(viewer.callArgs).toContain(
      'fetchAllKeysetItems((cursor) => client.pdf.annotations.list.query({ fileKey : input.fileKey, cursor }),)',
    );
    expect(viewer.callArgs).toContain(
      'client.pdf.annotations.list.query({ fileKey : input.fileKey, cursor })',
    );
  });

  test('MCP classification: keychain stays gated, pdf annotations read', () => {
    expect(classifyTool('keychain.items.list', 'query')).toBe('gated');
    expect(classifyTool('keychain.shares.list', 'query')).toBe('gated');
    expect(classifyTool('pdf.annotations.list', 'query')).toBe('read');
  });

  test('keyset indexes in schema, migration 0062, journal and snapshot chain', () => {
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
      'packages/server/src/db/migrations/0062_keychain-pdf-keyset-indexes.sql',
    );
    expect(sqlStatements(migration)).toEqual([
      'DROP INDEX IF EXISTS "keychain_items_user_idx"',
      'CREATE INDEX IF NOT EXISTS "keychain_items_user_idx" ON "keychain_items" USING btree ("user_id","title","id")',
      'DROP INDEX IF EXISTS "keychain_shares_user_idx"',
      'CREATE INDEX IF NOT EXISTS "keychain_shares_user_idx" ON "keychain_shares" USING btree ("user_id","created_at" DESC,"id" DESC)',
      'DROP INDEX IF EXISTS "pdf_annotations_user_file_idx"',
      'CREATE INDEX IF NOT EXISTS "pdf_annotations_user_file_idx" ON "pdf_annotations" USING btree ("user_id","file_key","page","created_at","id")',
    ]);
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries.find((entry) => entry.idx === 62)).toMatchObject({
      idx: 62,
      tag: '0062_keychain-pdf-keyset-indexes',
    });
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0062_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0061_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });
});
