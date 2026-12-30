import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { searchChunks } from '../../../packages/client/src/db/search-schema';
import { SEARCH_EMBEDDING_HNSW_SQL } from '../../../packages/server/src/db/search-embedding-sql';
import {
  chunkSearchBody,
  deleteSearchChunks,
  reciprocalRankFusion,
  replaceSearchChunks,
  SEARCH_CHUNK_CHARS,
  SEARCH_EMBEDDING_DIMENSIONS,
  searchProjection,
  validateSearchEmbedding,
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
    expect(config.checks.map((check) => check.name)).toContain('search_chunks_embedding_dimension');
    expect(config.checks.map((check) => check.name)).toContain(
      'search_chunks_embedding_model_pair',
    );
    const columnNames = config.columns.map((column) => column.name);
    expect(columnNames).toContain('embedding');
    expect(columnNames).toContain('embedding_model');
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
      'embedding',
      'embeddingModel',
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
      {
        entityType: 'document',
        entityId: 'd1',
        nodeId: null,
        title: 'T',
        snippet: 's',
        rank: 0.5,
        scores: { lexical: null, fuzzy: null, semantic: null },
      },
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
            lexical_score: 0.6,
            fuzzy_score: null,
            semantic_score: 0.9,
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
        scores: { lexical: 0.6, fuzzy: null, semantic: 0.9 },
      },
    ]);
    await expect(searchProjection(db, 'u1', 'x', { fuzzyThreshold: 1.5 })).rejects.toThrow(
      'fuzzyThreshold',
    );
  });
});

describe('hybrid search fusion (row 26)', () => {
  const embedding = (hot: number): number[] =>
    Array.from({ length: SEARCH_EMBEDDING_DIMENSIONS }, (_, i) => (i === hot ? 1 : 0));

  test('reciprocalRankFusion sums 1/(k+rank) across lists', () => {
    expect(reciprocalRankFusion([1, 1, 1])).toBeCloseTo(3 / 61);
    expect(reciprocalRankFusion([1, null, 2], 60)).toBeCloseTo(1 / 61 + 1 / 62);
    expect(reciprocalRankFusion([null, undefined])).toBe(0);
    // Consensus across lists beats a single-list hit; within one
    // list, better rank always scores higher.
    expect(reciprocalRankFusion([10, 10])).toBeGreaterThan(reciprocalRankFusion([1]));
    expect(reciprocalRankFusion([1])).toBeGreaterThan(reciprocalRankFusion([2]));
    expect(() => reciprocalRankFusion([0])).toThrow('rank');
    expect(() => reciprocalRankFusion([1], 0)).toThrow('rrfK');
  });

  test('validateSearchEmbedding enforces fixed dimension and finite values', () => {
    expect(validateSearchEmbedding(embedding(3))).toHaveLength(SEARCH_EMBEDDING_DIMENSIONS);
    expect(() => validateSearchEmbedding([1, 2, 3])).toThrow('384 dimensions');
    expect(() => validateSearchEmbedding(embedding(0).map(() => 0))).toThrow('zero vector');
    const nan = embedding(0);
    nan[5] = Number.NaN;
    expect(() => validateSearchEmbedding(nan)).toThrow('finite');
  });

  test('writer stamps embeddings with their model and refuses misalignment', async () => {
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
      body: 'semantic body',
      embeddings: [embedding(7)],
      embeddingModel: 'test-embed-v1',
    });
    expect(inserted[0]?.embeddingModel).toBe('test-embed-v1');
    expect(inserted[0]?.embedding).toEqual(embedding(7));
    await expect(
      replaceSearchChunks(tx, {
        userId: 'u1',
        entityType: 'document',
        entityId: 'd1',
        title: 'Notes',
        body: 'semantic body',
        embeddings: [embedding(7), null],
        embeddingModel: 'test-embed-v1',
      }),
    ).rejects.toThrow('align with chunks');
    await expect(
      replaceSearchChunks(tx, {
        userId: 'u1',
        entityType: 'document',
        entityId: 'd1',
        title: 'Notes',
        body: 'semantic body',
        embeddings: [embedding(7)],
      }),
    ).rejects.toThrow('embeddingModel is required');
  });

  test('query validates embedding/model pairing, rrfK and semantic threshold', async () => {
    const db = { execute: async () => ({ rows: [] }) };
    await expect(
      searchProjection(db, 'u1', 'hello', { queryEmbedding: embedding(1) }),
    ).rejects.toThrow('embeddingModel is required');
    await expect(
      searchProjection(db, 'u1', 'hello', {
        queryEmbedding: [1, 2],
        embeddingModel: 'test-embed-v1',
      }),
    ).rejects.toThrow('384 dimensions');
    await expect(searchProjection(db, 'u1', 'hello', { rrfK: 0 })).rejects.toThrow('rrfK');
    await expect(searchProjection(db, 'u1', 'hello', { semanticThreshold: 2 })).rejects.toThrow(
      'semanticThreshold',
    );
    expect(
      await searchProjection(db, 'u1', 'hello', {
        queryEmbedding: embedding(1),
        embeddingModel: 'test-embed-v1',
      }),
    ).toEqual([]);
  });

  test('migration 0054 carries the pgvector HNSW block verbatim', async () => {
    const statements = (
      await Bun.file(
        new URL(
          '../../../packages/server/src/db/migrations/0055_search_embedding_rrf.sql',
          import.meta.url,
        ),
      ).text()
    )
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim());
    expect(statements).toHaveLength(5);
    expect(statements[0]?.split('\n').at(-1)).toBe(
      'ALTER TABLE "search_chunks" ADD COLUMN "embedding" real[];',
    );
    expect(statements.slice(1)).toEqual([
      'ALTER TABLE "search_chunks" ADD COLUMN "embedding_model" text;',
      'ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_embedding_dimension" CHECK ("search_chunks"."embedding" is null or cardinality("search_chunks"."embedding") = 384);',
      'ALTER TABLE "search_chunks" ADD CONSTRAINT "search_chunks_embedding_model_pair" CHECK (("search_chunks"."embedding" is null) = ("search_chunks"."embedding_model" is null));',
      SEARCH_EMBEDDING_HNSW_SQL.trim(),
    ]);
  });
});
