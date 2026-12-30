import { describe, expect, test } from 'bun:test';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  agentMessages,
  auditEvents,
  blobs,
  conversations,
  docSnapshots,
  docUpdates,
  docVersions,
  fileVersions,
  idempotencyKeys,
  jobs,
  layouts,
  mcpTokens,
  mediaDerivatives,
  nodes,
  outboxEvents,
  searchChunks,
  userSettings,
  workspaceMembers,
  workspaces,
} from '../../../packages/server/src/db/schema';

/**
 * DB checklist §23 concrete schema sketch (PLAN row 8, issue #224):
 * the target tables that have landed stay landed under their sketch
 * names with their sketch columns, so a rename or removal fails
 * here instead of silently reopening the sketch. Boxes whose
 * tables have not landed yet stay open in database.md §23 with the
 * remainder named; this test pins only what exists.
 */
type SketchTable = Parameters<typeof getTableConfig>[0];

function tableName(table: SketchTable): string {
  return getTableConfig(table).name;
}

function columnNames(table: SketchTable): string[] {
  return Object.values(getTableColumns(table)).map((column) => column.name);
}

describe('db schema sketch landed tables', () => {
  test('workspace and node identity tables carry their sketch columns', () => {
    expect(tableName(workspaces)).toBe('workspaces');
    expect(columnNames(workspaces)).toEqual(
      expect.arrayContaining(['kind', 'slug', 'owner_id', 'storage_bytes']),
    );
    expect(tableName(workspaceMembers)).toBe('workspace_members');
    expect(columnNames(workspaceMembers)).toContain('role');
    expect(tableName(nodes)).toBe('nodes');
    expect(columnNames(nodes)).toEqual(
      expect.arrayContaining(['workspace_id', 'parent_id', 'kind', 'version', 'deleted_at']),
    );
  });

  test('collab and file tables key by node and blob', () => {
    expect(tableName(docUpdates)).toBe('doc_updates');
    expect(columnNames(docUpdates)).toEqual(expect.arrayContaining(['node_id', 'seq']));
    expect(tableName(docVersions)).toBe('doc_versions');
    expect(columnNames(docVersions)).toEqual(
      expect.arrayContaining(['node_id', 'version_no', 'blob_sha']),
    );
    expect(tableName(blobs)).toBe('blobs');
    expect(columnNames(blobs)).toEqual(
      expect.arrayContaining(['sha256', 'size_bytes', 'content_type', 'storage_key']),
    );
    expect(tableName(fileVersions)).toBe('file_versions');
    expect(columnNames(fileVersions)).toEqual(
      expect.arrayContaining(['node_id', 'version_no', 'blob_sha']),
    );
    expect(tableName(docSnapshots)).toBe('doc_snapshots');
    expect(columnNames(docSnapshots)).toEqual(
      expect.arrayContaining(['node_id', 'workspace_id', 'upto_seq', 'state', 'plaintext']),
    );
    expect(tableName(mediaDerivatives)).toBe('media_derivatives');
    expect(columnNames(mediaDerivatives)).toEqual(
      expect.arrayContaining(['node_id', 'kind', 'blob_sha', 'recipe_version']),
    );
  });

  test('chat, settings and search tables carry their sketch columns', () => {
    expect(tableName(conversations)).toBe('conversations');
    expect(columnNames(conversations)).toEqual(
      expect.arrayContaining(['workspace_id', 'kind', 'last_seq']),
    );
    expect(tableName(agentMessages)).toBe('chat_messages');
    expect(columnNames(agentMessages)).toEqual(
      expect.arrayContaining(['conversation_id', 'sender_id', 'seq', 'client_id']),
    );
    expect(tableName(userSettings)).toBe('user_settings');
    expect(columnNames(userSettings)).toContain('schema_version');
    expect(tableName(layouts)).toBe('layouts');
    expect(columnNames(layouts)).toEqual(
      expect.arrayContaining(['workspace_id', 'schema_version']),
    );
    expect(tableName(searchChunks)).toBe('search_chunks');
    expect(columnNames(searchChunks)).toEqual(
      expect.arrayContaining(['workspace_id', 'title', 'body', 'search_vector']),
    );
  });

  test('system tables: audit, outbox, jobs, idempotency and api tokens', () => {
    expect(tableName(auditEvents)).toBe('audit_events');
    expect(columnNames(auditEvents)).toEqual(
      expect.arrayContaining(['workspace_id', 'actor_type', 'actor_id', 'action']),
    );
    expect(tableName(outboxEvents)).toBe('outbox_events');
    expect(columnNames(outboxEvents)).toEqual(
      expect.arrayContaining(['workspace_id', 'topic', 'delivered_at']),
    );
    expect(tableName(jobs)).toBe('jobs');
    expect(columnNames(jobs)).toEqual(
      expect.arrayContaining([
        'workspace_id',
        'kind',
        'payload',
        'status',
        'run_at',
        'attempts',
        'dedupe_key',
      ]),
    );
    expect(tableName(idempotencyKeys)).toBe('idempotency_keys');
    expect(columnNames(idempotencyKeys)).toEqual(
      expect.arrayContaining(['workspace_id', 'actor_id', 'key', 'request_hash', 'status']),
    );
    expect(tableName(mcpTokens)).toBe('mcp_tokens');
    expect(columnNames(mcpTokens)).toEqual(
      expect.arrayContaining(['token_hash', 'prefix', 'expires_at', 'revoked_at', 'last_used_at']),
    );
  });
});
