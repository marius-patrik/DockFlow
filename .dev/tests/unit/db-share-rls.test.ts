import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMigrationJournal } from '../../../packages/server/src/db/migrate';
import { RLS_HELPERS_SQL } from '../../../packages/server/src/db/rls-helpers';
import { SHARE_RLS_POLICIES, SHARE_RLS_SQL } from '../../../packages/server/src/db/share-rls-sql';
import { validateRlsContext } from '../../../packages/server/src/db/validate-rls-context';
import { setRlsShareTokenHash } from '../../../packages/server/src/workspace-rls';

/**
 * Share-path RLS (database.md §15, rows 9/18/47): CAD collaboration
 * sharees and guest share links stack permissive policies beside
 * the tenant membership policy, so cross-workspace collaboration
 * survives a non-owner role. Behaviour against real Postgres is
 * `.dev/scripts/tenant-rls-smoke.ts` (share section); these gates
 * pin the wiring, migration verbatim-identity and journal.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const poolQueryConstants = (source: string): string[] =>
  [...source.matchAll(/pool\.query\(([A-Z][A-Z0-9_]+)\)/g)].map((match) => match[1]!);
const contextArgs = (source: string, fn: string): string[] =>
  [...source.matchAll(new RegExp(`${fn}\\((?:db, )?\\{ ([^}]+) \\}`, 'g'))].map(
    (match) => match[1]!,
  );

const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0042_share_rls_policies.sql'),
  'utf8',
);

describe('share-path RLS policies (rows 9/18/47)', () => {
  test('policy stack is select/update/insert on cad_designs, guest read-only', () => {
    expect(SHARE_RLS_POLICIES).toEqual([
      'cad_designs_share_select',
      'cad_designs_share_update',
      'cad_designs_share_insert',
    ]);
    for (const policy of SHARE_RLS_POLICIES) {
      expect(SHARE_RLS_SQL).toContain(`drop policy if exists ${policy} on app.cad_designs`);
    }
    expect(SHARE_RLS_SQL).toContain('as permissive for select to public using (%s)');
    expect(SHARE_RLS_SQL).toContain(
      'as permissive for update to public using (%s) with check (%s)',
    );
    expect(SHARE_RLS_SQL).toContain('as permissive for insert to public with check (%s)');
    // Guest path keys on the presented token hash; member path on
    // the share role; both honour the workspace shard-key pin.
    expect(SHARE_RLS_SQL).toContain("current_setting('app.share_token_hash', true)");
    expect(SHARE_RLS_SQL).toContain('dockflow_private.cad_share_role(');
    expect(SHARE_RLS_SQL).toContain('dockflow_private.cad_link_role(');
    expect(SHARE_RLS_SQL).toContain("current_setting('app.workspace_id', true)");
    // Ownership/workspace pinning on writes.
    expect(SHARE_RLS_SQL).toContain('user_id = dockflow_private.cad_row_owner(id)');
    expect(SHARE_RLS_SQL).toContain('workspace_id = dockflow_private.cad_row_workspace(id)');
  });

  test('helpers resolve owner/share/link roles security-definer', () => {
    for (const fn of ['cad_row_design_id', 'cad_share_role', 'cad_link_role']) {
      expect(RLS_HELPERS_SQL).toContain(`create or replace function dockflow_private.${fn}(`);
    }
    expect(RLS_HELPERS_SQL).toContain("c.name = '__collab__:' || p_design_id::text");
    expect(RLS_HELPERS_SQL).toContain("(l ->> 'revokedAt') is null");
  });

  test('migration 0041 carries helpers + policies verbatim and journals cleanly', () => {
    expect(
      migration.split(
        RLS_HELPERS_SQL.trim()
          .replaceAll('app.cad_designs', 'public.cad_designs')
          .replaceAll('app.workspace_members', 'public.workspace_members')
          .replaceAll('auth."user"', 'public."user"')
          .replaceAll(
            'set search_path = app, auth, system, public, pg_temp',
            'set search_path = public, pg_temp',
          ),
      ),
    ).toHaveLength(2);
    expect(
      migration.split(
        SHARE_RLS_SQL.trim()
          .replaceAll('app.cad_designs', 'public.cad_designs')
          .replaceAll("schemaname = 'app'", "schemaname = 'public'"),
      ),
    ).toHaveLength(2);
    const journal = parseMigrationJournal(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    );
    expect(journal.map((entry) => entry.tag).filter((tag) => tag.startsWith('0042_'))).toEqual([
      '0042_share_rls_policies',
    ]);
  });

  test('db:push converges share policies after audit/outbox', () => {
    const push = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    const calls = poolQueryConstants(push);
    expect(calls.slice(calls.indexOf('TENANT_RLS_SQL'))).toEqual([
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

  test('guest openLink establishes the share-token RLS context', () => {
    const cad = readFileSync(path.join(root, 'packages/server/src/cad-collaboration.ts'), 'utf8');
    expect(contextArgs(cad, 'runWithRlsContext')).toEqual(['shareTokenHash: hash(input.token)']);
  });

  test('share token hash validation is fail-closed sha256 hex', async () => {
    const hash = 'a'.repeat(64);
    expect(validateRlsContext({ shareTokenHash: hash }).shareTokenHash).toBe(hash);
    expect(() => validateRlsContext({ shareTokenHash: 'not-a-hash' })).toThrow('sha256');
    expect(() => validateRlsContext({ shareTokenHash: '  ' })).toThrow('sha256');
    let executed = false;
    const tx = {
      execute: async () => {
        executed = true;
      },
    };
    await expect(setRlsShareTokenHash(tx, 'nope')).rejects.toThrow('sha256');
    expect(executed).toBe(false);
    await setRlsShareTokenHash(tx, hash);
    expect(executed).toBe(true);
  });
});
