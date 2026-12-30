import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  CONVERSATION_PARTICIPANT_BACKFILL_SQL,
  NODE_SHARING_RLS_POLICIES,
  NODE_SHARING_RLS_SQL,
} from '../../../packages/server/src/db/node-sharing-rls-sql';
import {
  conversationParticipants,
  nodeShares,
  shareLinks,
} from '../../../packages/server/src/db/schema';
import {
  hashShareToken,
  isNodeShareRole,
  isShareLinkRole,
  shareRoleRank,
  strongestShareRole,
} from '../../../packages/server/src/node-sharing';
import { normalizeSql, parseSqlStatements } from './sql-statements';

/**
 * Conversation participants + node sharing (database.md §1, migration
 * 0044): schema shape (exclusive subject arc, live-grant uniques,
 * hashed-token link), role resolution helpers, and the migration
 * carrying the owner-participant backfill + RLS verbatim from the
 * convergence module. Live-Postgres proof (cursor monotonicity,
 * subtree inheritance, link resolve/revoke, CHECK refusals) is in
 * `.dev/scripts/db-wiring-smoke.ts`.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0052_participants-node-sharing.sql'),
  'utf8',
);

describe('share role resolution (§1)', () => {
  test('roles rank viewer < commenter < editor < owner', () => {
    expect([
      shareRoleRank('viewer'),
      shareRoleRank('commenter'),
      shareRoleRank('editor'),
      shareRoleRank('owner'),
    ]).toEqual([1, 2, 3, 4]);
  });

  test('strongest live role wins; empty resolves to no access', () => {
    expect(strongestShareRole([])).toBeNull();
    expect(strongestShareRole([null, undefined])).toBeNull();
    expect(strongestShareRole(['viewer', 'editor', 'commenter'])).toBe('editor');
    expect(strongestShareRole(['owner', 'viewer'])).toBe('owner');
  });

  test('link roles never include owner', () => {
    expect(isShareLinkRole('viewer')).toBe(true);
    expect(isShareLinkRole('editor')).toBe(true);
    expect(isShareLinkRole('owner')).toBe(false);
    expect(isNodeShareRole('owner')).toBe(true);
    expect(isNodeShareRole('admin')).toBe(false);
  });

  test('token hash is sha256 hex, stable and token-sensitive', () => {
    const hash = hashShareToken('secret-token');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashShareToken('secret-token')).toBe(hash);
    expect(hashShareToken('other-token')).not.toBe(hash);
  });
});

describe('participants/sharing schema shape (§1)', () => {
  test('conversation_participants: composite PK, role/cursor checks, workspace FK', () => {
    const config = getTableConfig(conversationParticipants);
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual([
      'conversation_id',
      'user_id',
    ]);
    expect(config.checks.map((c) => c.name).sort()).toEqual([
      'conversation_participants_read_seq_nonnegative',
      'conversation_participants_role',
    ]);
    const workspace = config.columns.find((c) => c.name === 'workspace_id');
    expect(workspace?.notNull).toBe(true);
    expect(config.foreignKeys).toHaveLength(3);
  });

  test('node_shares: exclusive arc check + two live-subject partial uniques', () => {
    const config = getTableConfig(nodeShares);
    expect(config.checks.map((c) => c.name)).toContain('node_shares_exclusive_subject');
    const uniques = config.indexes.filter((i) => i.config.unique);
    expect(uniques.map((i) => i.config.name).sort()).toEqual([
      'node_shares_live_user_idx',
      'node_shares_live_workspace_idx',
    ]);
    for (const unique of uniques) expect(unique.config.where).toBeDefined();
  });

  test('share_links: token hash unique, role check excludes owner', () => {
    const config = getTableConfig(shareLinks);
    const uniques = config.indexes.filter((i) => i.config.unique);
    expect(uniques.map((i) => i.config.name)).toEqual(['share_links_token_hash_idx']);
    expect(config.checks.map((c) => c.name).sort()).toEqual([
      'share_links_expiry',
      'share_links_role',
      'share_links_token_hash',
    ]);
  });
});

describe('migration 0052 carries backfill + RLS verbatim', () => {
  test('owner participant backfill is the convergence statement', () => {
    const statements = parseSqlStatements(migration);
    const backfill = statements.find((statement) =>
      statement.startsWith('insert into conversation_participants'),
    );
    expect(backfill).toBe(normalizeSql(CONVERSATION_PARTICIPANT_BACKFILL_SQL));
    const comments = migration
      .split('\n')
      .filter((line) => line.trim().startsWith('-- data-migration:'));
    expect(comments).toHaveLength(1);
  });

  test('all seven RLS policies ride the migration and the module', () => {
    expect([...NODE_SHARING_RLS_POLICIES]).toEqual([
      'conversation_participants_tenant_member_all',
      'conversation_participants_self_select',
      'conversation_participants_self_update',
      'node_shares_tenant_member_all',
      'node_shares_subject_select',
      'share_links_tenant_member_all',
      'share_links_token_select',
    ]);
    const migrationStatements = parseSqlStatements(migration);
    // The RLS block rides the migration verbatim as one DO-block
    // statement, normalised exactly (position-independent: later
    // trigger/privilege statements follow it).
    // Namespaces (migration 0064) moved these tables to app; the
    // historical 0052 migration carries the public-qualified form.
    const historicalRlsSql = NODE_SHARING_RLS_SQL.replace(
      /app\.(conversation_participants|node_shares|share_links)/g,
      'public.$1',
    ).replaceAll("schemaname = 'app'", "schemaname = 'public'");
    expect(migrationStatements).toContain(normalizeSql(historicalRlsSql));
    const policyNames = [
      ...normalizeSql(NODE_SHARING_RLS_SQL).matchAll(/create policy (\w+)/g),
    ].map((match) => match[1]);
    expect(policyNames.sort()).toEqual([...NODE_SHARING_RLS_POLICIES].sort());
  });

  test('every conversation writer ensures the owner participant', () => {
    const writers = [
      'packages/server/src/agent/conversation-procedures.ts',
      'packages/server/src/backup.ts',
      'packages/server/src/context-bus/send-procedure.ts',
    ];
    // Exact ensure sites per writer (row 4: no count floor):
    // create + branch + append-heal, backup restore, context-bus create.
    const ensures = Object.fromEntries(
      writers.map((writer) => [
        writer,
        readFileSync(path.join(root, writer), 'utf8')
          .split('\n')
          .filter((line) => line.includes('await ensureConversationParticipant(')).length,
      ]),
    );
    expect(ensures).toEqual({
      'packages/server/src/agent/conversation-procedures.ts': 3,
      'packages/server/src/backup.ts': 1,
      'packages/server/src/context-bus/send-procedure.ts': 1,
    });
  });
});
