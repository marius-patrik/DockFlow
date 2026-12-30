import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validateRlsContext } from '../../../packages/client/src/db/validate-rls-context';
import { parseMigrationJournal } from '../../../packages/server/src/db/migrate';
import { RLS_HELPERS_SQL } from '../../../packages/server/src/db/rls-helpers';
import { SHARE_RLS_POLICIES, SHARE_RLS_SQL } from '../../../packages/server/src/db/share-rls-sql';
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
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0041_share_rls_policies.sql'),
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
      expect(SHARE_RLS_SQL).toContain(`drop policy if exists ${policy} on public.cad_designs`);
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
    expect(migration).toContain(RLS_HELPERS_SQL.trim());
    expect(migration).toContain(SHARE_RLS_SQL.trim());
    const journal = parseMigrationJournal(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    );
    expect(journal.map((entry) => entry.tag)).toContain('0041_share_rls_policies');
  });

  test('db:push converges share policies after audit/outbox', () => {
    const push = readFileSync(path.join(root, '.dev/scripts/db-push.ts'), 'utf8');
    expect(push).toContain('SHARE_RLS_SQL');
    expect(push.indexOf('await pool.query(SHARE_RLS_SQL)')).toBeGreaterThan(
      push.indexOf('await pool.query(AUDIT_OUTBOX_RLS_SQL)'),
    );
  });

  test('guest openLink establishes the share-token RLS context', () => {
    const cad = readFileSync(path.join(root, 'packages/server/src/cad-collaboration.ts'), 'utf8');
    expect(cad).toContain('runWithRlsContext({ shareTokenHash: hash(input.token) }');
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
