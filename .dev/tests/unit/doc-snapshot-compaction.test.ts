import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { APPEND_ONLY_TABLES } from '../../../packages/server/src/db/append-only-sql';
import { docSnapshots } from '../../../packages/server/src/db/doc-log-schema';
import { docPlaintextProjection } from '../../../packages/server/src/doc-plaintext-projection';
import { DOC_SNAPSHOT_DEFAULT_POLICY } from '../../../packages/server/src/doc-snapshot';
import { documentSnapshotProcedures } from '../../../packages/server/src/document-snapshot-procedures';
import { buildToolRegistry } from '../../../packages/server/src/mcp/build-tool-registry';
import { t } from '../../../packages/server/src/procedure';
import { resolveDocSnapshotPolicy } from '../../../packages/server/src/resolve-doc-snapshot-policy';
import { shouldCompactDoc } from '../../../packages/server/src/should-compact-doc';

/**
 * CRDT persistence remainder (database.md §22, PLAN row 19):
 * doc_snapshots + configurable compaction policy + plaintext
 * projection, exposed through document.snapshot.* (auto-MCP).
 */

describe('doc snapshot schema + migration', () => {
  test('doc_snapshots carries state, upto_seq, workspace and plaintext', () => {
    expect(getTableConfig(docSnapshots).name).toBe('doc_snapshots');
    const columns = Object.values(getTableColumns(docSnapshots)).map((c) => c.name);
    expect(columns).toEqual(
      expect.arrayContaining([
        'node_id',
        'workspace_id',
        'upto_seq',
        'state',
        'content_hash',
        'plaintext',
        'compacted_updates',
        'created_by',
      ]),
    );
  });

  test('workspace_id is NOT NULL and the append-only guard covers the table', () => {
    expect(getTableColumns(docSnapshots).workspaceId?.notNull).toBe(true);
    expect(APPEND_ONLY_TABLES.map((entry) => entry.table)).toContain('doc_snapshots');
  });

  test('migration 0028 creates the table with the append-only guard', () => {
    const sql = readFileSync(
      path.join(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0028_doc_snapshots.sql',
      ),
      'utf8',
    );
    // Parsed segments: created tables, column definitions of the
    // CREATE TABLE body, and append-only trigger names.
    const segments = sql.split('--> statement-breakpoint');
    const created = segments.flatMap((body) =>
      [...body.matchAll(/CREATE TABLE "([^"]+)"/g)].map((match) => match[1]),
    );
    expect(created).toEqual(['doc_snapshots']);
    const columns = new Map(
      [...(segments[0] ?? '').matchAll(/^\t"([^"]+)" (.+),?$/gm)].map(
        (match) => [match[1], match[2]?.replace(/,$/, '')] as const,
      ),
    );
    expect(columns.get('workspace_id')).toBe('uuid NOT NULL');
    expect([...sql.matchAll(/create trigger (\w+)/g)].map((match) => match[1])).toEqual([
      'doc_snapshots_append_only',
    ]);
  });
});

describe('compaction policy (settings, not a gate)', () => {
  test('defaults apply when settings are absent or junk', () => {
    expect(resolveDocSnapshotPolicy(undefined)).toEqual(DOC_SNAPSHOT_DEFAULT_POLICY);
    expect(
      resolveDocSnapshotPolicy({
        'database.docSnapshotUpdateThreshold': 'soon',
        'database.docSnapshotPruneUpdates': 'yes',
      }),
    ).toEqual(DOC_SNAPSHOT_DEFAULT_POLICY);
  });

  test('stored settings resolve and clamp to sane bounds', () => {
    expect(
      resolveDocSnapshotPolicy({
        'database.docSnapshotUpdateThreshold': 5,
        'database.docSnapshotByteThreshold': 2048,
        'database.docSnapshotPruneUpdates': true,
        'database.docUpdateCoalesceMs': 250,
      }),
    ).toEqual({
      updateThreshold: 5,
      byteThreshold: 2048,
      pruneUpdates: true,
      docUpdateCoalesceMs: 250,
    });
    expect(
      resolveDocSnapshotPolicy({ 'database.docSnapshotUpdateThreshold': 0 }).updateThreshold,
    ).toBe(1);
  });

  test('thresholds decide, empty tail never compacts', () => {
    const policy = {
      updateThreshold: 3,
      byteThreshold: 1000,
      pruneUpdates: false,
      docUpdateCoalesceMs: 0,
    };
    expect(shouldCompactDoc({ updatesSinceSnapshot: 0, bytesSinceSnapshot: 9999, policy })).toBe(
      false,
    );
    expect(shouldCompactDoc({ updatesSinceSnapshot: 2, bytesSinceSnapshot: 10, policy })).toBe(
      false,
    );
    expect(shouldCompactDoc({ updatesSinceSnapshot: 3, bytesSinceSnapshot: 10, policy })).toBe(
      true,
    );
    expect(shouldCompactDoc({ updatesSinceSnapshot: 1, bytesSinceSnapshot: 1000, policy })).toBe(
      true,
    );
  });
});

describe('plaintext projection', () => {
  test('source text wins when present', () => {
    expect(
      docPlaintextProjection(JSON.stringify({ sourceText: 'hello world', content: null })),
    ).toBe('hello world');
  });

  test('rich content text nodes project in order', () => {
    const payload = JSON.stringify({
      sourceText: '',
      content: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Alpha' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'beta' }] },
        ],
      },
    });
    expect(docPlaintextProjection(payload)).toBe('Alpha beta');
  });

  test('unparseable payload projects empty, state stays authoritative', () => {
    expect(docPlaintextProjection('not json')).toBe('');
    expect(docPlaintextProjection('42')).toBe('');
  });
});

describe('snapshot API projects as MCP tools', () => {
  test('document.snapshot status/load/compact are tools', () => {
    const router = t.router({
      document: t.router({ snapshot: documentSnapshotProcedures }),
    });
    const paths = buildToolRegistry(router).map((tool) => tool.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        'document.snapshot.status',
        'document.snapshot.load',
        'document.snapshot.compact',
      ]),
    );
  });
});
