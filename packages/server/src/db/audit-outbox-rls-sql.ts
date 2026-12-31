/**
 * Audit/outbox RLS policies with the audited system path
 * (database.md §15, rows 9/18/47). `audit_events`/`outbox_events`
 * carry nullable `user_id`/`workspace_id`: system and token actors
 * write rows with a null workspace, and the outbox relay claims and
 * completes rows across every tenant. The tenant-table membership
 * policy (`db/tenant-rls-sql.ts`) cannot express that, so these
 * tables get their own shape, identical on both:
 * `<table>_member_or_system_all` FOR ALL TO public, USING and
 * WITH CHECK both admit a row when
 *
 *   (a) the transaction is on the audited system path
 *       (`app.system_actor = 'on'`, set transaction-locally by
 *       `setRlsSystemActor`/`withSystemActor` in
 *       `workspace-rls.ts` — background jobs and system-actor
 *       writes only), or
 *   (b) the row names a workspace the `app.user_id` principal is a
 *       member of (SECURITY DEFINER helper, as tenant tables),
 *       pinned to `app.workspace_id` when that shard-key GUC is
 *       set, or
 *   (c) the row is workspace-less and names the principal itself
 *       (`user_id = app.user_id`) — the shape most current writers
 *       produce.
 *
 * A system row (null user, null workspace) is therefore visible and
 * writable only on the system path, and an unset principal sees and
 * writes nothing under a non-owner role: fail-closed, no permissive
 * null clause. `outbox_deliveries` has no tenant columns of its
 * own; its policy admits the system path (the relay ledger) or a
 * member/self row of the parent event.
 *
 * Panel SQL cannot abuse the system GUC: audit/outbox/deliveries
 * are internal tables and the panel role holds no grant on them
 * (`database/internal-tables.ts`, `db/rls-enforcement-sql.ts`).
 * Like the tenant tables this is the expand phase — ENABLE without
 * FORCE, so today's owner connection keeps bypassing and no live
 * writer breaks, while any non-owner NOBYPASSRLS role (the
 * production app-role shape after `db:roles`) is bound immediately.
 * FORCE flips with the host role separation, never before.
 *
 * Applied by migration 0040 for production and by `db:push` after
 * drizzle-kit (which does not model these policies) so both
 * convergence paths land the same state. Idempotent: drop-if-exists
 * then create, guarded per table so a partial schema converges.
 */

export const AUDIT_OUTBOX_RLS_TABLES: readonly string[] = [
  'audit_events',
  'outbox_events',
  'outbox_deliveries',
];

export function auditOutboxRlsPolicyName(table: string): string {
  return `${table}_member_or_system_all`;
}

const SYSTEM_EXPR = `(select nullif(current_setting('app.system_actor', true), '')) = 'on'`;

function memberExpr(prefix: string): string {
  return (
    `(${prefix}workspace_id is not null ` +
    `and dockflow_private.has_workspace_role(${prefix}workspace_id, ` +
    `nullif(current_setting('app.user_id', true), ''), null) ` +
    `and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
    `or ${prefix}workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) ` +
    `or (${prefix}workspace_id is null and ${prefix}user_id is not null ` +
    `and ${prefix}user_id = nullif(current_setting('app.user_id', true), ''))`
  );
}

const AUDIT_OUTBOX_EXPR = `${SYSTEM_EXPR} or (${memberExpr('')})`;

// The parent-event subquery runs under outbox_events' own policy:
// a member/self principal already admitted there matches here, and
// the system path short-circuits before it is consulted.
const DELIVERIES_EXPR =
  `${SYSTEM_EXPR} or exists (select 1 from system.outbox_events e ` +
  `where e.id = outbox_deliveries.event_id and (${memberExpr('e.')}))`;

export const AUDIT_OUTBOX_RLS_SQL = `
do $$
begin
  if exists (select from pg_tables where schemaname = 'system' and tablename = 'audit_events') then
    execute 'alter table system.audit_events enable row level security';
    execute 'drop policy if exists audit_events_member_or_system_all on system.audit_events';
    execute format(
      'create policy audit_events_member_or_system_all on system.audit_events as permissive for all to public using (%s) with check (%s)',
      $expr$${AUDIT_OUTBOX_EXPR}$expr$, $expr$${AUDIT_OUTBOX_EXPR}$expr$);
  end if;
  if exists (select from pg_tables where schemaname = 'system' and tablename = 'outbox_events') then
    execute 'alter table system.outbox_events enable row level security';
    execute 'drop policy if exists outbox_events_member_or_system_all on system.outbox_events';
    execute format(
      'create policy outbox_events_member_or_system_all on system.outbox_events as permissive for all to public using (%s) with check (%s)',
      $expr$${AUDIT_OUTBOX_EXPR}$expr$, $expr$${AUDIT_OUTBOX_EXPR}$expr$);
  end if;
  if exists (select from pg_tables where schemaname = 'system' and tablename = 'outbox_deliveries') then
    execute 'alter table system.outbox_deliveries enable row level security';
    execute 'drop policy if exists outbox_deliveries_member_or_system_all on system.outbox_deliveries';
    execute format(
      'create policy outbox_deliveries_member_or_system_all on system.outbox_deliveries as permissive for all to public using (%s) with check (%s)',
      $expr$${DELIVERIES_EXPR}$expr$, $expr$${DELIVERIES_EXPR}$expr$);
  end if;
end $$;
`;
