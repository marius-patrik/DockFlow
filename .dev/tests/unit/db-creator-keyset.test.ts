import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { documentStates } from '../../../packages/client/src/db/document-schema';
import {
  blenderScenes,
  cadDesigns,
  diagrams,
  illustratorDocuments,
  presentations,
  sheetWorkbooks,
} from '../../../packages/client/src/db/schema';
import { fetchAllKeysetItems } from '../../../packages/client/src/lib/fetch-all-keyset-items';
import { creatorKeysetPage } from '../../../packages/server/src/creator-keyset-page';
import { creatorListInput } from '../../../packages/server/src/creator-list-input';
import { LEGACY_NODE_ID_SQL } from '../../../packages/server/src/db/legacy-node-id-sql';
import { decodeCreatorCursor } from '../../../packages/server/src/decode-creator-cursor';
import { encodeCreatorCursor } from '../../../packages/server/src/encode-creator-cursor';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';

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
    const where = read('packages/server/src/creator-list-where.ts');
    expect(where).toContain('if (cursor.pinned === undefined) throw new Error');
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
    const families: [string, string][] = [
      ['packages/server/src/diagrams.ts', "kind: 'diagram'"],
      ['packages/server/src/sheet.ts', "kind: 'sheet'"],
      ['packages/server/src/presentations/part-01.ts', "kind: 'slide'"],
      ['packages/server/src/illustrator.ts', "kind: 'vector'"],
      ['packages/server/src/blender/part-02.ts', "kind: 'blender'"],
      ['packages/server/src/cad/part-01.ts', "kind: 'cad'"],
      ['packages/server/src/document/part-03.ts', "kind: 'document'"],
    ];
    for (const [file, kind] of families) {
      const source = read(file);
      expect(source).toContain('creatorListInput');
      expect(source).toContain('creatorListWhere({');
      expect(source).toContain(kind);
      expect(source).toContain('.limit(limit + 1)');
      expect(source).toContain('nextCursor: page.nextCursor');
    }
    const where = read('packages/server/src/creator-list-where.ts');
    expect(where).toContain('dockflow_legacy_node_id');
    expect(where).toContain('is not null');
    // CAD hidden/meta-trashed rows and the library aggregate
    // exclude in SQL too.
    const cad = read('packages/server/src/cad/part-01.ts');
    expect(cad).toContain('starts_with');
    expect(cad).toContain("'documentMeta' ->> 'trashedAt'");
    const library = read('packages/server/src/cad-documents.ts');
    expect(library).toContain('ownedRows(ctx.session.user.id, !input.includeTrashed)');
  });

  test('client callers walk all pages under the list query key', () => {
    const callers: [string, string][] = [
      ['packages/client/src/components/LocationSwitcher.tsx', 'client.diagrams.list.query'],
      ['packages/client/src/store/register-diagram-host.ts', 'client.diagrams.list.query'],
      [
        'packages/client/src/components/slide/SlideFileSection.tsx',
        'client.presentations.list.query',
      ],
      [
        'packages/client/src/panels/SlidePanel/use-slide-panel-core.tsx',
        'client.presentations.list.query',
      ],
      ['packages/client/src/panels/BlenderPanel.tsx', 'client.blender.list.query'],
      ['packages/client/src/panels/CadPanel.tsx', 'client.cad.list.query'],
      ['packages/client/src/store/register-sheet-host.ts', 'client.sheet.list.query'],
      ['plugins/vector/components/illustrator-state.ts', 'client.illustrator.list.query'],
    ];
    for (const [file, call] of callers) {
      const source = read(file);
      expect(source).toMatch(/fetchAll(KeysetItems|KeysetPages|IllustratorPages|DiagramPages|SheetPages|PresentationPages|BlenderPages|CadPages)/);
      expect(source).toContain(call);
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
      expect(migration).toContain(
        `CREATE INDEX "${name}" ON "${getTableConfig(table).name}" USING btree ("user_id","updated_at" DESC,"id" DESC)`,
      );
    }
    // The SQL identity twin is verbatim in the migration and
    // re-applied by db-push for push-only hosts.
    expect(migration).toContain(LEGACY_NODE_ID_SQL);
    expect(read('.dev/scripts/db-push.ts')).toContain('LEGACY_NODE_ID_SQL');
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
