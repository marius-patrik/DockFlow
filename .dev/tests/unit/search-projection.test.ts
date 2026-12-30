import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { searchChunks } from '../../../packages/client/src/db/search-schema';
import {
  chunkSearchBody,
  deleteSearchChunks,
  replaceSearchChunks,
  SEARCH_CHUNK_CHARS,
  searchProjection,
} from '../../../packages/server/src/search-projection';

describe('search projection schema', () => {
  test('search_chunks has GIN vector index, unique chunk, checks', () => {
    const config = getTableConfig(searchChunks);
    expect(config.name).toBe('search_chunks');
    const indexNames = config.indexes.map((index) => index.config.name);
    expect(indexNames).toContain('search_chunks_vector_gin_idx');
    expect(indexNames).toContain('search_chunks_title_trgm_gin_idx');
    expect(indexNames).toContain('search_chunks_node_idx');
    expect(indexNames).toContain('search_chunks_entity_chunk_idx');
    const nodeColumn = config.columns.find((column) => column.name === 'node_id');
    expect(nodeColumn?.name).toBe('node_id');
    expect(config.foreignKeys.map((fk) => fk.getName())).toContain(
      'search_chunks_node_id_nodes_id_fk',
    );
    expect(config.checks.map((check) => check.name)).toContain(
      'search_chunks_chunk_index_nonnegative',
    );
    const vector = config.columns.find((column) => column.name === 'search_vector');
    expect(vector?.generated?.type).toBe('always');
  });
});

describe('chunkSearchBody', () => {
  test('empty and short bodies', () => {
    expect(chunkSearchBody('  ')).toEqual([]);
    expect(chunkSearchBody(' hello world ')).toEqual(['hello world']);
  });

  test('long body chunks overlap and cover the text', () => {
    const body = Array.from({ length: 400 }, (_, i) => `word${i}`).join(' ');
    const chunks = chunkSearchBody(body);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(SEARCH_CHUNK_CHARS);
    expect(chunks[0]).toContain('word0');
    expect(chunks.at(-1)).toContain('word399');
  });
});

describe('replaceSearchChunks', () => {
  test('deletes then inserts chunk rows; empty body only clears', async () => {
    const calls: string[] = [];
    let inserted: Array<Record<string, unknown>> = [];
    const tx = {
      delete: () => ({
        where: async () => {
          calls.push('delete');
        },
      }),
      insert: () => ({
        values: async (rows: Array<Record<string, unknown>>) => {
          calls.push('insert');
          inserted = rows;
        },
      }),
    };
    const count = await replaceSearchChunks(tx, {
      userId: 'u1',
      entityType: 'document',
      entityId: 'd1',
      title: 'Title',
      body: 'hello searchable world',
    });
    expect(count).toBe(1);
    expect(calls).toEqual(['delete', 'insert']);
    expect(inserted[0]).toMatchObject({
      userId: 'u1',
      chunkIndex: 0,
      title: 'Title',
      nodeId: null,
    });

    const cleared = await replaceSearchChunks(tx, {
      userId: 'u1',
      entityType: 'document',
      entityId: 'd1',
      title: '',
      body: ' ',
    });
    expect(Object.keys(inserted[0]!).sort()).toEqual([
      'body',
      'chunkIndex',
      'entityId',
      'entityType',
      'nodeId',
      'title',
      'userId',
    ]);
    expect(cleared).toBe(0);
  });

  test('fail-closed on empty scope fields', async () => {
    const tx = {
      delete: () => ({ where: async () => {} }),
      insert: () => ({ values: async () => {} }),
    };
    await expect(
      replaceSearchChunks(tx, { userId: '', entityType: 'x', entityId: 'y', title: '', body: 'z' }),
    ).rejects.toThrow('userId');
  });
});

describe('searchProjection', () => {
  test('maps rows and fail-closed on empty user/query', async () => {
    const db = {
      execute: async () => ({
        rows: [{ entity_type: 'document', entity_id: 'd1', title: 'T', snippet: 's', rank: 0.5 }],
      }),
    };
    expect(await searchProjection(db, 'u1', 'hello')).toEqual([
      { entityType: 'document', entityId: 'd1', nodeId: null, title: 'T', snippet: 's', rank: 0.5 },
    ]);
    await expect(searchProjection(db, '', 'hello')).rejects.toThrow('userId');
    await expect(searchProjection(db, 'u1', ' ')).rejects.toThrow('query');
  });
});

describe('search projection workspace/node stamping', () => {
  test('writer stamps workspace and node ids on every chunk', async () => {
    let inserted: Array<Record<string, unknown>> = [];
    const tx = {
      delete: () => ({ where: async () => {} }),
      insert: () => ({
        values: async (rows: Array<Record<string, unknown>>) => {
          inserted = rows;
        },
      }),
    };
    await replaceSearchChunks(tx, {
      userId: 'u1',
      entityType: 'document',
      entityId: 'd1',
      title: 'Notes',
      body: 'searchable body',
      workspaceId: 'ws-1',
      nodeId: 'node-1',
    });
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ workspaceId: 'ws-1', nodeId: 'node-1' });
  });

  test('deleteSearchChunks clears one entity and validates scope', async () => {
    let deleted = 0;
    const tx = {
      delete: () => ({
        where: async () => {
          deleted += 1;
        },
      }),
      insert: () => ({ values: async () => {} }),
    };
    await deleteSearchChunks(tx, { userId: 'u1', entityType: 'document', entityId: 'd1' });
    expect(deleted).toBe(1);
    await expect(
      deleteSearchChunks(tx, { userId: 'u1', entityType: '', entityId: 'd1' }),
    ).rejects.toThrow('entityType');
  });
});

describe('searchProjection fused ranking options', () => {
  test('maps node id and validates fuzzy threshold', async () => {
    const db = {
      execute: async () => ({
        rows: [
          {
            entity_type: 'document',
            entity_id: 'd1',
            node_id: 'node-1',
            title: 'Quarterly notes',
            snippet: 'quarterly',
            rank: 1.25,
          },
        ],
      }),
    };
    expect(await searchProjection(db, 'u1', 'quarterly', { fuzzyThreshold: 0.2 })).toEqual([
      {
        entityType: 'document',
        entityId: 'd1',
        nodeId: 'node-1',
        title: 'Quarterly notes',
        snippet: 'quarterly',
        rank: 1.25,
      },
    ]);
    await expect(searchProjection(db, 'u1', 'x', { fuzzyThreshold: 1.5 })).rejects.toThrow(
      'fuzzyThreshold',
    );
  });
});
