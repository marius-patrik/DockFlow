import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { dbConnections } from '../../../packages/server/src/db/schema';
import { dbConnectionKeysetPage } from '../../../packages/server/src/db-connection-keyset-page';
import { decodeDbConnectionCursor } from '../../../packages/server/src/decode-db-connection-cursor';
import { decodeProfileCursor } from '../../../packages/server/src/decode-profile-cursor';
import { encodeDbConnectionCursor } from '../../../packages/server/src/encode-db-connection-cursor';
import { encodeProfileCursor } from '../../../packages/server/src/encode-profile-cursor';
import { keysetListInput } from '../../../packages/server/src/keyset-list-input';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { profileKeysetPage } from '../../../packages/server/src/profile-keyset-page';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * database.md §22: keyset pagination on the profiles and
 * database-connections lists. Profiles page in folder-name
 * order with invalid folders excluded before paging;
 * connections page `(name, id)` asc — the name order they
 * already used, id breaking equal-name ties — with the owner
 * filter and tuple resume in the SQL WHERE. Both expose
 * `{ items, nextCursor }` with a `limit + 1` probe. The walks
 * mirror the resume predicates; the same scenarios run against
 * real PostgreSQL (and real profile folders) in
 * db-wiring-smoke.ts.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');
const structure = (rel: string) => tsStructure(read(rel));
const methodCalls = (rel: string) =>
  [...read(rel).matchAll(/\.(\w+)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map(
    (match) => `${match[1]}(${match[2]!.replace(/\s+/g, ' ').trim()})`,
  );
const parseCreateIndexes = (sql: string) =>
  [
    ...sql.matchAll(
      /CREATE INDEX (?:IF NOT EXISTS )?"([^"]+)" ON "([^"]+)" USING btree \(([^)]+)\)/g,
    ),
  ].map((match) => ({
    name: match[1],
    table: match[2],
    columns: match[3]!.split(',').map((column) => {
      const parsed = /"([^"]+)"\s*(DESC)?/.exec(column.trim());
      return { name: parsed![1], order: parsed![2] ? 'desc' : 'asc' };
    }),
  }));
const objectReturns = (rel: string) =>
  [...read(rel).matchAll(/return \{([^}]*)\}/g)].map((match) =>
    match[1]!.replace(/\s+/g, ' ').trim(),
  );

// Equal names pin the id tie-break; the other account's row and
// the invalid profile folder are excluded before paging, so
// pages stay full.
const connections = [
  { id: 1, userId: 'me', name: 'beta' },
  { id: 2, userId: 'me', name: 'alpha' },
  { id: 3, userId: 'me', name: 'alpha' },
  { id: 4, userId: 'me', name: 'gamma' },
  { id: 5, userId: 'me', name: 'alpha' },
  { id: 6, userId: 'other', name: 'alpha' },
];

function fetchConnections(cursor: string | undefined, limit: number) {
  const decoded = decodeDbConnectionCursor(cursor);
  const visible = connections
    .filter((row) => row.userId === 'me')
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id))
    .filter(
      (row) =>
        !decoded || row.name > decoded.name || (row.name === decoded.name && row.id > decoded.id),
    );
  return dbConnectionKeysetPage(visible.slice(0, limit + 1), limit);
}

const folders = [
  { entry: 'delta', valid: true },
  { entry: 'alpha', valid: true },
  { entry: 'bravo-invalid', valid: false },
  { entry: 'charlie', valid: true },
  { entry: 'bravo', valid: true },
  { entry: 'echo', valid: true },
];

function fetchProfiles(cursor: string | undefined, limit: number) {
  const decoded = decodeProfileCursor(cursor);
  const visible = folders
    .filter((folder) => folder.valid)
    .sort((a, b) => (a.entry < b.entry ? -1 : a.entry > b.entry ? 1 : 0))
    .filter((folder) => !decoded || folder.entry > decoded.entry);
  return profileKeysetPage(visible.slice(0, limit + 1), limit);
}

describe('profiles + db connections keyset pagination (§22)', () => {
  test('connections order is name asc, id asc, owner-scoped before paging', () => {
    const page = fetchConnections(undefined, 3);
    expect(page.items.map((row) => row.id)).toEqual([2, 3, 5]);
    expect(page.nextCursor).not.toBeNull();
  });

  test('walking connection pages covers every owned row once', async () => {
    const all = await fetchAllKeysetItems(async (cursor) => fetchConnections(cursor, 2));
    expect(all.map((row) => row.id)).toEqual([2, 3, 5, 1, 4]);
    expect(new Set(all.map((row) => row.id)).size).toBe(all.length);
  });

  test('profiles order is folder-name asc, invalid folders excluded before paging', async () => {
    const first = fetchProfiles(undefined, 2);
    expect(first.items.map((folder) => folder.entry)).toEqual(['alpha', 'bravo']);
    const all = await fetchAllKeysetItems(async (cursor) => fetchProfiles(cursor, 2));
    expect(all.map((folder) => folder.entry)).toEqual([
      'alpha',
      'bravo',
      'charlie',
      'delta',
      'echo',
    ]);
  });

  test('exact page-size boundary and empty/end pages close with null cursor', () => {
    expect(fetchConnections(undefined, 5).nextCursor).toBeNull();
    expect(fetchProfiles(undefined, 5).nextCursor).toBeNull();
    expect(dbConnectionKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    expect(profileKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    const connEnd = encodeDbConnectionCursor({ name: 'gamma', id: 4 });
    expect(fetchConnections(connEnd, 3)).toEqual({ items: [], nextCursor: null });
    const profileEnd = encodeProfileCursor({ entry: 'echo' });
    expect(fetchProfiles(profileEnd, 3)).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors fail closed for both families', () => {
    expect(decodeDbConnectionCursor(undefined)).toBeNull();
    expect(decodeProfileCursor(undefined)).toBeNull();
    const bad = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    for (const cursor of [
      'not-a-cursor!!',
      bad({ name: 'alpha' }),
      bad({ name: 1, id: 2 }),
      bad({ name: 'alpha', id: 0 }),
    ]) {
      expect(() => decodeDbConnectionCursor(cursor)).toThrow('Invalid pagination cursor');
    }
    for (const cursor of [
      'not-a-cursor!!',
      bad({}),
      bad({ entry: '' }),
      bad({ entry: '../x' }),
      bad({ entry: 3 }),
    ]) {
      expect(() => decodeProfileCursor(cursor)).toThrow('Invalid pagination cursor');
    }
  });

  test('shared input bounds cursor and limit, bare call is page one', () => {
    expect(keysetListInput.parse(undefined)).toBeUndefined();
    expect(keysetListInput.parse({ limit: 500 })).toEqual({ limit: 500 });
    expect(() => keysetListInput.parse({ limit: 501 })).toThrow();
    expect(() => keysetListInput.parse({ limit: 0 })).toThrow();
  });

  test('both procedures page through the shared shape with limit + 1', () => {
    const profiles = structure('packages/server/src/profiles.ts');
    expect(profiles.callArgs).toContain('requireTupleCursor(input?.cursor)');
    expect(profiles.calls).toContain('keysetPage');
    expect(methodCalls('packages/server/src/profiles.ts')).toContain('slice(0, limit + 1)');
    expect(profiles.memberChains).toContain('page.nextCursor');
    expect(objectReturns('packages/server/src/profiles.ts')).toContain(
      'items: page.items.map(({ manifest, layers',
    );
    const connectionsParsed = structure('packages/server/src/database/connection-procedures.ts');
    expect(connectionsParsed.imports).toContain('../keyset-list-input:keysetListInput');
    expect(connectionsParsed.callArgs).toContain('protectedProcedure.input(keysetListInput)');
    expect(connectionsParsed.callArgs).toContain('decodeDbConnectionCursor(input?.cursor)');
    expect(connectionsParsed.callArgs).toContain('gt(dbConnections.name, cursor.name)');
    expect(connectionsParsed.callArgs).toContain('gt(dbConnections.id, cursor.id)');
    expect(methodCalls('packages/server/src/database/connection-procedures.ts')).toContain(
      'limit(limit + 1)',
    );
    expect(objectReturns('packages/server/src/database/connection-procedures.ts')).toContain(
      'items: page.items.map(publicConnection), nextCursor: page.nextCursor',
    );
  });

  test('database panel walks all connection pages under the list query key', () => {
    const panel = structure('packages/client/src/panels/DatabasePanel.tsx');
    expect(panel.calls).toContain('fetchAllKeysetItems');
    expect(panel.calls).toContain('client.db.connections.list.query');
    expect(panel.callArgs).toContain('trpc.db.connections.list.queryKey()');
  });

  test('MCP auto-projection classifies both lists as read', () => {
    expect(classifyTool('profiles.list', 'query')).toBe('read');
    expect(classifyTool('db.connections.list', 'query')).toBe('read');
  });

  test('connections are backed by a (user, name, id) index, migration 0061', () => {
    const index = getTableConfig(dbConnections).indexes.find(
      (entry) => entry.config.name === 'db_connections_user_idx',
    );
    expect(index?.config.columns.map((column) => (column as { name: string }).name)).toEqual([
      'user_id',
      'name',
      'id',
    ]);
    const migration = read(
      'packages/server/src/db/migrations/0061_db-connections-keyset-index.sql',
    );
    expect(parseCreateIndexes(migration)).toContainEqual({
      name: 'db_connections_user_idx',
      table: 'db_connections',
      columns: [
        { name: 'user_id', order: 'asc' },
        { name: 'name', order: 'asc' },
        { name: 'id', order: 'asc' },
      ],
    });
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries.find((entry) => entry.idx === 61)).toMatchObject({
      idx: 61,
      tag: '0061_db-connections-keyset-index',
    });
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0061_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0060_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });
});
