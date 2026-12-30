import { WORKSPACE_CONTRACT_TABLES } from './workspace-backfill-sql';

/**
 * Tenant-table RLS policies (PLAN rows 9/47, database.md §2/§15,
 * issue #322). The 24 contract tables carry `workspace_id NOT NULL`
 * (migration 0026, after the row 21 flip), so every tenant row names
 * exactly one workspace and Postgres can refuse cross-tenant access
 * itself instead of trusting every query's owner filter.
 *
 * Policy shape, identical on every contract table:
 * `<table>_tenant_member_all` FOR ALL TO public, USING and WITH CHECK
 * both require (a) the transaction-local `app.user_id` principal to be
 * a member of the row's workspace, answered by the SECURITY DEFINER
 * helper (`db/rls-helpers.ts`, a policy subquery on
 * `workspace_members` recurses), and (b) when the transaction also
 * sets `app.workspace_id` (the shard key, §19), the row's workspace
 * to be that workspace — the `(select …)` initplan wrapper evaluates
 * the GUC once per statement, not per row. Unset `app.user_id` fails
 * closed: the helper returns false for a null principal, so a
 * transaction that never identifies itself sees and writes nothing
 * under a non-owner role.
 *
 * Expand phase: ENABLE without FORCE. The table owner (today's app
 * connection on hosts that have not run the `db:roles` flip, §5)
 * still bypasses, so no live writer breaks; any non-owner
 * NOBYPASSRLS role — the production app role shape — is bound
 * immediately. FORCE flips together with the host role separation
 * and per-transaction GUC wiring (`setRlsUserId` /
 * `setRlsWorkspaceId` in `workspace-rls.ts`), never before: forcing
 * first would deny every current writer that does not set the GUC.
 *
 * `audit_events`/`outbox_events`/`outbox_deliveries` carry their
 * own member-or-system policies (`db/audit-outbox-rls-sql.ts`,
 * migration 0030): system rows with a null workspace are admitted
 * only on the audited `app.system_actor` path, never by a
 * permissive null clause here.
 *
 * Applied by migration 0029 for production and by `db:push` after
 * drizzle-kit (which does not model these policies) so both
 * convergence paths land the same state. Idempotent: drop-if-exists
 * then create, guarded per table so a partial schema converges.
 */

export const TENANT_RLS_TABLES: readonly string[] = WORKSPACE_CONTRACT_TABLES.map(
  ({ table }) => table,
);

export function tenantRlsPolicyName(table: string): string {
  return `${table}_tenant_member_all`;
}

const TENANT_RLS_EXPR =
  `dockflow_private.has_workspace_role(workspace_id, ` +
  `nullif(current_setting('app.user_id', true), ''), null) ` +
  `and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;

export const TENANT_RLS_SQL = `
do $$
declare
  t text;
begin
  foreach t in array array[${TENANT_RLS_TABLES.map((t) => `'${t}'`).join(', ')}] loop
    if exists (select from pg_tables where schemaname = 'public' and tablename = t) then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists %I on public.%I', t || '_tenant_member_all', t);
      execute format(
        'create policy %I on public.%I as permissive for all to public using (%s) with check (%s)',
        t || '_tenant_member_all', t, $expr$${TENANT_RLS_EXPR}$expr$, $expr$${TENANT_RLS_EXPR}$expr$);
    end if;
  end loop;
end $$;
`;
