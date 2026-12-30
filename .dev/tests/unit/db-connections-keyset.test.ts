import { describe, expect, test } from 'bun:test';
import { fetchAllDbConnectionPages } from '../../../packages/client/src/lib/fetch-all-db-connection-pages';
import { dbConnectionsKeysetPage } from '../../../packages/server/src/database/db-connections-keyset-page';
import { decodeDbConnectionCursor } from '../../../packages/server/src/database/decode-db-connection-cursor';
import { encodeDbConnectionCursor } from '../../../packages/server/src/database/encode-db-connection-cursor';

/**
 * database.md §22: the saved-connections list pages by (name, id)
 * keyset cursor, and the client pages through the whole list so
 * the Database panel sees every connection.
 */
const row = (id: number, name: string) => ({ id, name });

describe('db connections keyset page (§22)', () => {
  test('a full probe page returns limit rows and a cursor at the last returned row', () => {
    const page = dbConnectionsKeysetPage([row(1, 'alpha'), row(2, 'beta'), row(3, 'gamma')], 2);
    expect(page.connections.map((item) => item.id)).toEqual([1, 2]);
    expect(decodeDbConnectionCursor(page.nextCursor as string)).toEqual({ name: 'beta', id: 2 });
  });

  test('connections sharing a name page by the id tie-break', () => {
    const page = dbConnectionsKeysetPage([row(4, 'prod'), row(7, 'prod'), row(9, 'prod')], 2);
    expect(page.connections.map((item) => item.id)).toEqual([4, 7]);
    expect(decodeDbConnectionCursor(page.nextCursor as string)).toEqual({ name: 'prod', id: 7 });
  });

  test('an exact page-size result ends with a null cursor', () => {
    const page = dbConnectionsKeysetPage([row(1, 'alpha')], 1);
    expect(page.connections.map((item) => item.id)).toEqual([1]);
    expect(page.nextCursor).toBeNull();
  });

  test('an empty result is an empty page with a null cursor', () => {
    expect(dbConnectionsKeysetPage([], 100)).toEqual({ connections: [], nextCursor: null });
  });

  test('a cursor round-trips names with unicode and punctuation', () => {
    const cursor = encodeDbConnectionCursor({ name: 'produkce / hlavní (eu)', id: 42 });
    expect(decodeDbConnectionCursor(cursor)).toEqual({ name: 'produkce / hlavní (eu)', id: 42 });
  });

  test('malformed cursors refuse with a named error', () => {
    expect(() => decodeDbConnectionCursor('not-a-cursor')).toThrow('Invalid pagination cursor');
    const wrongShape = Buffer.from(JSON.stringify({ name: 'alpha', id: 'x' }), 'utf8').toString(
      'base64url',
    );
    expect(() => decodeDbConnectionCursor(wrongShape)).toThrow('Invalid pagination cursor');
    const zeroId = Buffer.from(JSON.stringify({ name: 'alpha', id: 0 }), 'utf8').toString(
      'base64url',
    );
    expect(() => decodeDbConnectionCursor(zeroId)).toThrow('Invalid pagination cursor');
  });
});

describe('fetchAllDbConnectionPages (§22)', () => {
  test('concatenates every page in order', async () => {
    const pages = new Map<string | null, { connections: number[]; nextCursor: string | null }>([
      [null, { connections: [1, 2], nextCursor: 'c1' }],
      ['c1', { connections: [3], nextCursor: 'c2' }],
      ['c2', { connections: [4, 5], nextCursor: null }],
    ]);
    const items = await fetchAllDbConnectionPages(async (cursor) => pages.get(cursor) as never);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  test('a repeated cursor refuses instead of looping', async () => {
    await expect(
      fetchAllDbConnectionPages(async () => ({ connections: [1], nextCursor: 'same' })),
    ).rejects.toThrow('Keyset pagination made no progress');
  });
});
