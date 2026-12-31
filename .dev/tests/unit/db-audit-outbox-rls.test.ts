import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  AUDIT_OUTBOX_RLS_SQL,
  AUDIT_OUTBOX_RLS_TABLES,
  auditOutboxRlsPolicyName,
} from '../../../packages/server/src/db/audit-outbox-rls-sql';
import { parseMigrationJournal } from '../../../packages/server/src/db/migrate';

/**
 * Audit/outbox RLS + audited system path (rows 9/18/47,
 * database.md §15): member rows, self rows and system rows each
 * have exactly one admission path, unset principal fails closed,
 * ENABLE without FORCE until the host role separation.
 * Cross-tenant behaviour against real Postgres is
 * `.dev/scripts/tenant-rls-smoke.ts`; these gates pin the wiring,
 * the migration verbatim-identity and journal validity.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const poolQueryConstants = (source: string): string[] =>
  [...source.matchAll(/pool\.query\(([A-Z][A-Z0-9_]+)\)/g)].map((match) => match[1]!);
const contextArgs = (source: string, fn: string): string[] =>
  [...source.matchAll(new RegExp(`${fn}\\((?:db, )?\\{ ([^}]+) \\}`, 'g'))].map(
    (match) => match[1]!,
  );

const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0041_audit_outbox_rls_system_path.sql'),
  'utf8',
);

describe('audit/outbox RLS policies (rows 9/18/47)', () => {
  test('policy set is exactly audit, outbox and the delivery ledger', () => {
    expect(AUDIT_OUTBOX_RLS_TABLES).toEqual(['audit_events', 'outbox_events', 'outbox_deliveries']);
    for (const table of AUDIT_OUTBOX_RLS_TABLES) {
      expect(AUDIT_OUTBOX_RLS_SQL).toContain(
        `alter table system.${table} enable row level security`,
      );
      expect(AUDIT_OUTBOX_RLS_SQL).toContain(auditOutboxRlsPolicyName(table));
    }
  });

  test('member, self and system paths are each explicit, fail-closed', () => {
    // Audited system path: transaction-local GUC, exact 'on'.
    expect(AUDIT_OUTBOX_RLS_SQL).toContain(
      "(select nullif(current_setting('app.system_actor', true), '')) = 'on'",
    );
    // Workspace rows: membership via the definer helper + shard pin.
    expect(AUDIT_OUTBOX_RLS_SQL).toContain(
      "dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null)",
    );
    expect(AUDIT_OUTBOX_RLS_SQL).toContain(
      "(select nullif(current_setting('app.workspace_id', true), '')::uuid)",
    );
    // Workspace-less rows: only the named principal itself.
    expect(AUDIT_OUTBOX_RLS_SQL).toContain(
      "workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')",
    );
    // Delivery ledger scopes through the parent event.
    expect(AUDIT_OUTBOX_RLS_SQL).toContain(
      'exists (select 1 from system.outbox_events e where e.id = outbox_deliveries.event_id',
    );
    // Expand phase is ENABLE-only (owner bypass remains until the
    // host role flip); the smoke proves the non-owner role is bound
    // while the owner path still writes.
  });

  test('migration 0040 carries the builder SQL verbatim and journals cleanly', () => {
    // Namespaces (0064) moved these tables to system; historical
    // 0041 carries the public-qualified form.
    expect(
      migration.split(
        AUDIT_OUTBOX_RLS_SQL.trim()
          .replaceAll('system.', 'public.')
          .replaceAll("schemaname = 'system'", "schemaname = 'public'"),
      ),
    ).toHaveLength(2);
    const journal = parseMigrationJournal(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    );
    expect(journal.map((entry) => entry.tag).filter((tag) => tag.startsWith('0041_'))).toEqual([
      '0041_audit_outbox_rls_system_path',
    ]);
  });

  test('db:push converges the same policies after the tenant policies', () => {
    const push = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    expect(poolQueryConstants(push)).toEqual([
      'RLS_HELPERS_SQL',
      'DB_PUSH_PRE_PUSH_EXTENSION_SQL',
      'DB_PUSH_CHAT_SEQ_BACKFILL_SQL',
      'NODE_SIBLING_DEDUPE_SQL',
      'PLAYLIST_ORDER_CONTRACT_SQL',
      'WORKSPACE_STAMP_SQL',
      'WORKSPACE_BACKFILL_SQL',
      'APPEND_ONLY_SQL',
      'LEGACY_NODE_ID_SQL',
      'TENANT_RLS_SQL',
      'AUDIT_OUTBOX_RLS_SQL',
      'SHARE_RLS_SQL',
      'CONVERSATION_PARTICIPANT_BACKFILL_SQL',
      'NODE_SHARING_RLS_SQL',
      'METADATA_RLS_SQL',
      'NODE_SUBTYPES_RLS_SQL',
      'WORKSPACE_SETTINGS_RLS_SQL',
      'SEARCH_EMBEDDING_HNSW_SQL',
      'NODE_COMMENTS_TAGS_RLS_SQL',
      'MEDIA_ASSET_SQL',
      'MEDIA_ASSET_BACKFILL_SQL',
    ]);
  });

  test('writer and relay stamp the RLS context their rows need', () => {
    const writer = readFileSync(
      path.join(root, 'packages/server/src/write-audit-and-outbox.ts'),
      'utf8',
    );
    expect(
      [...writer.matchAll(/setRlsContext\(tx, \{([\s\S]*?)\}\);/g)].map((match) =>
        match[1]!
          .trim()
          .split('\n')
          .map((line) => line.trim()),
      ),
    ).toEqual([
      [
        'userId: input.userId ?? null,',
        'workspaceId: input.workspaceId ?? null,',
        "systemActor: input.actorType === 'system' || !input.userId,",
      ],
    ]);
    const relay = [
      'packages/server/src/create-drizzle-outbox-store.ts',
      'packages/server/src/list-outbox-after.ts',
    ]
      .map((file) => readFileSync(path.join(root, file), 'utf8'))
      .join('\n');
    expect(contextArgs(relay, 'withWorkspace')).toEqual(['userId: input.userId']);
    expect([...relay.matchAll(/withSystemActor\(\s*db,/g)]).toHaveLength(5);
    expect([...relay.matchAll(/\{ userId: ([^}]+) \}/g)].map((match) => match[1])).toEqual([
      'event.userId, workspaceId: event.workspaceId',
      'input.userId',
    ]);
  });
});
