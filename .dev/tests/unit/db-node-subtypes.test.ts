import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  nodeComments,
  nodeTags,
  tags,
} from '../../../packages/server/src/db/node-comments-tags-schema';
import { NODE_SUBTYPES_RLS_SQL } from '../../../packages/server/src/db/node-subtypes-rls-sql';
import {
  documents,
  sheetCells,
  sheets,
  sheetTabs,
} from '../../../packages/server/src/db/node-subtypes-schema';
import { searchChunks } from '../../../packages/server/src/db/search-schema';
import { legacyNodeId } from '../../../packages/server/src/legacy-node-id';
import { roleAtLeast } from '../../../packages/server/src/node-comments-tags';
import {
  countWords,
  planDocumentSubtype,
  planSheetProjection,
} from '../../../packages/server/src/node-subtypes';
import { fileNodeId } from '../../../packages/server/src/nodes-backfill';
import { parseSqlStatements } from './sql-statements';

const root = path.resolve(import.meta.dir, '../../..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0071_node-subtypes-polymorphic.sql'),
  'utf8',
);

describe('node subtype schema (rows 12-13)', () => {
  test('documents/sheets are 1:1 subtypes keyed by node_id PK/FK cascade', () => {
    for (const [table, name] of [
      [documents, 'documents'],
      [sheets, 'sheets'],
    ] as const) {
      const config = getTableConfig(table);
      expect(config.name).toBe(name);
      const nodeId = config.columns.find((column) => column.name === 'node_id');
      expect(nodeId?.primary).toBe(true);
      expect(nodeId?.notNull).toBe(true);
      expect(config.foreignKeys.map((fk) => fk.getName())).toContain(`${name}_node_id_nodes_id_fk`);
      expect(config.columns.map((column) => column.name)).toContain('workspace_id');
    }
    expect(getTableConfig(documents).columns.map((column) => column.name)).toEqual(
      expect.arrayContaining(['plaintext', 'word_count', 'document_state_id']),
    );
    expect(getTableConfig(sheets).columns.map((column) => column.name)).toEqual(
      expect.arrayContaining(['sheet_workbook_id', 'tab_count', 'cell_count']),
    );
  });

  test('sheet_tabs/sheet_cells sparse projection shape', () => {
    const tabs = getTableConfig(sheetTabs);
    expect(tabs.indexes.map((index) => index.config.name)).toEqual(
      expect.arrayContaining(['sheet_tabs_sheet_tab_key_idx', 'sheet_tabs_sheet_position_idx']),
    );
    const cells = getTableConfig(sheetCells);
    expect(cells.columns.map((column) => column.name)).toEqual(
      expect.arrayContaining([
        'tab_id',
        'sheet_node_id',
        'row_key',
        'col_key',
        'input',
        'value_text',
        'value_number',
        'value_boolean',
        'format',
      ]),
    );
    expect(cells.checks.map((check) => check.name)).toContain('sheet_cells_one_typed_value');
    expect(cells.foreignKeys.map((fk) => fk.getName())).toEqual(
      expect.arrayContaining([
        'sheet_cells_tab_id_sheet_tabs_id_fk',
        'sheet_cells_sheet_node_id_sheets_node_id_fk',
      ]),
    );
  });

  test('comments/tags FK to nodes.id; search has no polymorphic key', () => {
    expect(getTableConfig(nodeComments).foreignKeys.map((fk) => fk.getName())).toContain(
      'node_comments_node_id_nodes_id_fk',
    );
    expect(getTableConfig(nodeTags).foreignKeys.map((fk) => fk.getName())).toEqual(
      expect.arrayContaining(['node_tags_node_id_nodes_id_fk', 'node_tags_tag_id_tags_id_fk']),
    );
    expect(getTableConfig(tags).indexes.map((index) => index.config.name)).toContain(
      'tags_live_workspace_name_idx',
    );
    expect(getTableConfig(nodeComments).columns.map((column) => column.name)).toEqual(
      expect.arrayContaining(['author_name', 'quote', 'source', 'source_key', 'parent_comment_id']),
    );
    expect(getTableConfig(nodeComments).indexes.map((index) => index.config.name)).toContain(
      'node_comments_source_key_idx',
    );
    // Exact column set: the polymorphic (entity_type, entity_id)
    // key is gone, replaced by the node_id FK asserted below.
    expect(getTableConfig(searchChunks).columns.map((column) => column.name)).toEqual([
      'id',
      'user_id',
      'workspace_id',
      'node_id',
      'chunk_index',
      'title',
      'body',
      'embedding',
      'embedding_model',
      'search_vector',
      'updated_at',
    ]);
    const nodeId = getTableConfig(searchChunks).columns.find((column) => column.name === 'node_id');
    expect(nodeId?.notNull).toBe(true);
  });
});

describe('subtype planners', () => {
  test('document plaintext + word count projection', () => {
    const planned = planDocumentSubtype({
      nodeId: 'node-1',
      workspaceId: 'ws-1',
      documentStateId: 7,
      mode: 'markdown',
      content: null,
      sourceText: '# Title\n\nhello searchable world',
    });
    expect(planned.plaintext).toContain('hello searchable world');
    expect(planned.wordCount).toBe(countWords(planned.plaintext));
    expect(countWords('  one two\nthree ')).toBe(3);
    expect(countWords('')).toBe(0);
  });

  test('sheet workbook projects tabs + sparse typed cells in order', () => {
    const planned = planSheetProjection({
      sheetOrder: ['b', 'a'],
      sheets: {
        a: {
          id: 'a',
          name: 'Alpha',
          rowCount: 100,
          columnCount: 10,
          cellData: {
            '0': { '0': { v: 'hello' }, '1': { v: 42 }, '2': { v: true } },
            '1': { '0': { f: '=SUM(B1:B2)', v: 3 } },
            '2': { '0': {} },
          },
        },
        b: { id: 'b', name: 'Beta', hidden: 1, cellData: {} },
      },
    });
    expect(planned.tabs.map((tab) => [tab.tabKey, tab.position, tab.isHidden])).toEqual([
      ['b', 0, true],
      ['a', 1, false],
    ]);
    expect(planned.cells).toHaveLength(4);
    expect(planned.cells.find((cell) => cell.colKey === 1)?.valueNumber).toBe(42);
    expect(planned.cells.find((cell) => cell.rowKey === 1)?.input).toBe('=SUM(B1:B2)');
    expect(planned.searchBody).toContain('hello');
  });

  test('malformed workbook shapes project empty instead of throwing', () => {
    expect(planSheetProjection({ sheetOrder: [], sheets: {} }).tabs).toEqual([]);
    expect(planSheetProjection({ sheetOrder: undefined, sheets: [] } as never).cells).toEqual([]);
  });
});

describe('migration 0071', () => {
  test('carries contract + data-migration markers and RLS verbatim', () => {
    const markers = Array.from(
      migration.matchAll(/^-- (contract|data-migration):/gm),
      (match) => match[1],
    );
    expect(markers).toEqual(['data-migration', 'contract']);
    // The RLS convergence SQL rides the migration verbatim, once.
    expect(migration.split(NODE_SUBTYPES_RLS_SQL.trim())).toHaveLength(2);
    const statements = parseSqlStatements(migration);
    expect(statements).toContain('ALTER TABLE "search_chunks" DROP COLUMN "entity_type"');
    expect(statements).toContain('ALTER TABLE "search_chunks" DROP COLUMN "entity_id"');
    expect(statements).toContain(
      'CREATE UNIQUE INDEX "search_chunks_node_chunk_idx" ON "search_chunks" USING btree ("user_id","node_id","chunk_index")',
    );
  });

  test('deterministic node ids are stable and kind-scoped', () => {
    expect(legacyNodeId('u1', 'document', 7)).toBe(legacyNodeId('u1', 'document', 7));
    expect(legacyNodeId('u1', 'document', 7)).not.toBe(legacyNodeId('u1', 'sheet', 7));
    expect(fileNodeId('u1', 'pdf', 'path:a.pdf')).toBe(fileNodeId('u1', 'pdf', 'path:a.pdf'));
    expect(fileNodeId('u1', 'pdf', 'path:a.pdf')).not.toBe(fileNodeId('u1', 'pdf', 'path:b.pdf'));
  });

  test('node role ranking gates viewer/commenter/editor/owner', () => {
    expect(roleAtLeast('viewer', 'viewer')).toBe(true);
    expect(roleAtLeast('viewer', 'commenter')).toBe(false);
    expect(roleAtLeast('editor', 'commenter')).toBe(true);
    expect(roleAtLeast(null, 'viewer')).toBe(false);
  });
});
