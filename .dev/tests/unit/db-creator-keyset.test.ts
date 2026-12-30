import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { creatorKeysetPage } from '../../../packages/server/src/creator-keyset-page';
import { creatorListInput } from '../../../packages/server/src/creator-list-input';
import { documentStates } from '../../../packages/server/src/db/document-schema';
import { LEGACY_NODE_ID_SQL } from '../../../packages/server/src/db/legacy-node-id-sql';
import {
  blenderScenes,
  cadDesigns,
  diagrams,
  illustratorDocuments,
  presentations,
  sheetWorkbooks,
} from '../../../packages/server/src/db/schema';
import { decodeCreatorCursor } from '../../../packages/server/src/decode-creator-cursor';
import { encodeCreatorCursor } from '../../../packages/server/src/encode-creator-cursor';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * database.md §22: keyset pagination on the creator lists —
 * diagrams/sheet/slide/illustrator/blender/cad/document all
 * order `(updated_at, id)` desc (slide prepends pinned-first
 * from the deck JSON), trashed identity rows anti-join in
 * SQL before paging, `limit + 1` probe, `{ items,
 * nextCursor }`. The walk mirrors the SQL resume predicate;
 * the same scenarios run against real PostgreSQL in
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
  [...sql.matchAll(/CREATE INDEX (?:IF NOT EXISTS )?"([^"]+)" ON "([^"]+)" USING btree \(([^)]+)\)/g)].map(
    (match) => ({
      name: match[1],
      table: match[2],
      columns: match[3]!.split(',').map((column) => {
        const parsed = /"([^"]+)"\s*(DESC)?/.exec(column.trim());
        return { name: parsed![1], order: parsed![2] ? 'desc' : 'asc' };
      }),
    }),
  );
const normalizedTemplates = (rel: string) =>
  structure(rel).templates.map((template) => template.replace(/\s+/g, ' ').trim());

interface Row {
  id: number;
  pinned: boolean;
  trashed: boolean;
  updatedAt: Date;
}

const at = (iso: string) => new Date(iso);
// Equal updated_at pairs pin the id tie-break; id 5 is
// trashed (excluded before paging, so pages stay full); the
// pinned row 3 is older than every unpinned row.
const rows: Row[] = [
  { id: 1, pinned: true, trashed: false, updatedAt: at('2026-12-30T08:00:00Z') },
  { id: 2, pinned: false, trashed: false, updatedAt: at('2026-12-30T09:00:00Z') },
  { id: 3, pinned: true, trashed: false, updatedAt: at('2026-12-28T07:00:00Z') },
  { id: 4, pinned: false, trashed: false, updatedAt: at('2026-12-30T06:00:00Z') },
  { id: 5, pinned: false, trashed: true, updatedAt: at('2026-12-30T06:00:00Z') },
  { id: 6, pinned: false, trashed: false, updatedAt: at('2026-12-30T06:00:00Z') },
  { id: 7, pinned: false, trashed: false, updatedAt: at('2026-12-30T05:00:00Z') },
];

function fetchPage(cursor: string | undefined, limit: number, pinnedFirst = false) {
  const decoded = decodeCreatorCursor(cursor);
  const visible = rows
    .filter((row) => !row.trashed)
    .sort(
      (a, b) =>
        (pinnedFirst ? Number(b.pinned) - Number(a.pinned) : 0) ||
        b.updatedAt.getTime() - a.updatedAt.getTime() ||
        b.id - a.id,
    )
    .filter((row) => {
      if (!decoded) return true;
      const afterTuple =
        row.updatedAt.getTime() < Date.parse(decoded.updatedAt) ||
        (row.updatedAt.getTime() === Date.parse(decoded.updatedAt) && row.id < decoded.id);
      if (!pinnedFirst) return afterTuple;
      return decoded.pinned ? !row.pinned || afterTuple : !row.pinned && afterTuple;
    });
  return creatorKeysetPage(
    visible.slice(0, limit + 1),
    limit,
    pinnedFirst ? (row) => row.pinned : undefined,
  );
}

describe('creator keyset pagination (§22)', () => {
  test('order is updated_at desc, id desc, trashed excluded before paging', () => {
    const page = fetchPage(undefined, 3);
    expect(page.items.map((row) => row.id)).toEqual([2, 1, 6]);
    expect(page.nextCursor).not.toBeNull();
  });

  test('walking pages covers every live row once, pages stay full past trashed', () => {
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = fetchPage(cursor, 2);
      seen.push(...page.items.map((row) => row.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual([2, 1, 6, 4, 7, 3]);
    expect(new Set(seen).size).toBe(seen.length);
  });

  test('slide pinned-first walk crosses the pinned transition once', () => {
    const seen: number[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = fetchPage(cursor, 2, true);
      seen.push(...page.items.map((row) => row.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toEqual([1, 3, 2, 6, 4, 7]);
    const pinnedEnd = encodeCreatorCursor({
      pinned: true,
      updatedAt: '2026-12-28T07:00:00.000Z',
      id: 3,
    });
    expect(fetchPage(pinnedEnd, 2, true).items.map((row) => row.id)).toEqual([2, 6]);
  });

  test('exact page-size boundary and empty/end pages close with null cursor', () => {
    const page = fetchPage(undefined, 6);
    expect(page.items).toHaveLength(6);
    expect(page.nextCursor).toBeNull();
    expect(creatorKeysetPage([], 3)).toEqual({ items: [], nextCursor: null });
    const end = encodeCreatorCursor({ updatedAt: '2026-12-28T07:00:00.000Z', id: 3 });
    expect(fetchPage(end, 3)).toEqual({ items: [], nextCursor: null });
  });

  test('malformed cursors fail closed', () => {
    expect(decodeCreatorCursor(undefined)).toBeNull();
    expect(() => decodeCreatorCursor('not-a-cursor!!')).toThrow('Invalid pagination cursor');
    const bad = (value: unknown) =>
      Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
    expect(() =>
      decodeCreatorCursor(bad({ pinned: 'yes', updatedAt: '2026-12-30T08:00:00Z', id: 1 })),
    ).toThrow('Invalid pagination cursor');
    expect(() => decodeCreatorCursor(bad({ updatedAt: 'nope', id: 1 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeCreatorCursor(bad({ updatedAt: '2026-12-30T08:00:00Z', id: 0 }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeCreatorCursor(bad({ id: 1 }))).toThrow('Invalid pagination cursor');
    // A cursor without pinned cannot resume the slide list.
    const where = structure('packages/server/src/creator-list-where.ts');
    expect(where.comparisons).toContain('cursor.pinned === undefined');
    expect(where.calls).toContain("Error('Invalid pagination cursor')");
  });

  test('shared input bounds cursor and limit, bare call is page one', () => {
    expect(creatorListInput.parse(undefined)).toBeUndefined();
    expect(creatorListInput.parse({ limit: 500 })).toEqual({ limit: 500 });
    expect(() => creatorListInput.parse({ limit: 501 })).toThrow();
    expect(() => creatorListInput.parse({ limit: 0 })).toThrow();
  });

  test('client walker fetches every page and stops on a repeated cursor', async () => {
    const all = await fetchAllKeysetItems(async (cursor) => fetchPage(cursor, 2));
    expect(all.map((row) => row.id)).toEqual([2, 1, 6, 4, 7, 3]);
    const stuck = await fetchAllKeysetItems(async () => ({ items: [1], nextCursor: 'same' }));
    expect(stuck).toEqual([1, 1]);
  });

  test('every family pages through the shared helper with its kind', () => {
    const families: [string, string, string][] = [
      ['packages/server/src/diagrams.ts', 'diagram', './creator-list-input:creatorListInput'],
      ['packages/server/src/sheet.ts', 'sheet', './creator-list-input:creatorListInput'],
      [
        'packages/server/src/presentations/part-01.ts',
        'slide',
        '../creator-list-input:creatorListInput',
      ],
      ['packages/server/src/illustrator.ts', 'vector', './creator-list-input:creatorListInput'],
      [
        'packages/server/src/blender/blender-router.ts',
        'blender',
        '../creator-list-input:creatorListInput',
      ],
      ['packages/server/src/cad/part-01.ts', 'cad', '../creator-list-input:creatorListInput'],
      [
        'packages/server/src/document/part-03.ts',
        'document',
        '../creator-list-input:creatorListInput',
      ],
    ];
    for (const [file, kind, inputImport] of families) {
      const parsed = structure(file);
      expect(parsed.imports).toContain(inputImport);
      expect(parsed.callArgs).toContain('protectedProcedure.input(creatorListInput)');
      expect(parsed.calls).toContain('creatorListWhere');
      expect(parsed.stringProperties.kind).toContain(kind);
      expect(methodCalls(file)).toContain('limit(limit + 1)');
      expect(parsed.memberChains).toContain('page.nextCursor');
    }
    expect(normalizedTemplates('packages/server/src/creator-list-where.ts')).toContain(
      'not exists ( select 1 from ${} where ${} = dockflow_legacy_node_id(${}, ${}, ${}) and ${} is not null )',
    );
    // CAD hidden/meta-trashed rows and the library aggregate
    // exclude in SQL too.
    const cadTemplates = normalizedTemplates('packages/server/src/cad/part-01.ts');
    expect(cadTemplates).toContain('not starts_with(${}, ${})');
    expect(cadTemplates).toContain("coalesce(${} -> 'documentMeta' ->> 'trashedAt', '') = ''");
    expect(structure('packages/server/src/cad-documents.ts').callArgs).toContain(
      'ownedRows(ctx.session.user.id, ! input.includeTrashed)',
    );
  });

  test('client callers walk all pages under the list query key', () => {
    const callers: [string, string, string][] = [
      [
        'packages/client/src/components/LocationSwitcher.tsx',
        'fetchAllKeysetItems',
        'client.diagrams.list.query',
      ],
      [
        'packages/client/src/store/register-diagram-host.ts',
        'fetchAllKeysetItems',
        'client.diagrams.list.query',
      ],
      [
        'plugins/slide/components/slide/SlideFileSection.tsx',
        'fetchAllKeysetItems',
        'client.presentations.list.query',
      ],
      [
        'plugins/slide/components/SlidePanel/use-slide-panel-core.tsx',
        'fetchAllKeysetItems',
        'client.presentations.list.query',
      ],
      [
        'plugins/3d/components/BlenderPanel.tsx',
        'fetchAllBlenderPages',
        'client.blender.list.query',
      ],
      ['plugins/cad/components/CadPanel.tsx', 'fetchAllCadPages', 'trpc.cad.list.queryOptions'],
      [
        'packages/client/src/store/register-sheet-host.ts',
        'fetchAllKeysetItems',
        'client.sheet.list.query',
      ],
      [
        'plugins/vector/components/illustrator-state.ts',
        'fetchAllIllustratorPages',
        'client.illustrator.list.query',
      ],
    ];
    for (const [file, walker, call] of callers) {
      const parsed = structure(file);
      expect(parsed.identifiers).toContain(walker);
      expect(parsed.calls).toContain(call);
    }
  });

  test('MCP auto-projection classifies every creator list as read', () => {
    for (const path of [
      'diagrams.list',
      'sheet.list',
      'presentations.list',
      'illustrator.list',
      'blender.list',
      'cad.list',
      'document.state.list',
    ]) {
      expect(classifyTool(path, 'query')).toBe('read');
    }
  });

  test('lists are backed by (user, updated_at, id) indexes, migration 0060', () => {
    const tables: [Parameters<typeof getTableConfig>[0], string][] = [
      [diagrams, 'diagrams_user_updated_idx'],
      [sheetWorkbooks, 'sheet_workbooks_user_updated_idx'],
      [presentations, 'presentations_user_updated_idx'],
      [illustratorDocuments, 'illustrator_documents_user_updated_idx'],
      [blenderScenes, 'blender_scenes_user_updated_idx'],
      [cadDesigns, 'cad_designs_user_updated_idx'],
      [documentStates, 'document_states_user_idx'],
    ];
    const migration = read('packages/server/src/db/migrations/0060_creator-keyset-indexes.sql');
    for (const [table, name] of tables) {
      const index = getTableConfig(table).indexes.find((entry) => entry.config.name === name);
      expect(index?.config.columns.map((column) => (column as { name: string }).name)).toEqual([
        'user_id',
        'updated_at',
        'id',
      ]);
      expect(parseCreateIndexes(migration)).toContainEqual({
        name,
        table: getTableConfig(table).name,
        columns: [
          { name: 'user_id', order: 'asc' },
          { name: 'updated_at', order: 'desc' },
          { name: 'id', order: 'desc' },
        ],
      });
    }
    // The SQL identity twin is verbatim in the migration and
    // re-applied by db-push for push-only hosts.
    expect(migration.split(LEGACY_NODE_ID_SQL)).toHaveLength(2);
    expect(structure('.dev/scripts/db-push.ts').callArgs).toContain(
      'pool.query(LEGACY_NODE_ID_SQL)',
    );
    const journal = JSON.parse(read('packages/server/src/db/migrations/meta/_journal.json')) as {
      entries: { idx: number; tag: string }[];
    };
    expect(journal.entries.find((entry) => entry.idx === 60)).toMatchObject({
      idx: 60,
      tag: '0060_creator-keyset-indexes',
    });
    const snapshot = JSON.parse(
      read('packages/server/src/db/migrations/meta/0060_snapshot.json'),
    ) as { prevId: string };
    const previous = JSON.parse(
      read('packages/server/src/db/migrations/meta/0059_snapshot.json'),
    ) as { id: string };
    expect(snapshot.prevId).toBe(previous.id);
  });
});
