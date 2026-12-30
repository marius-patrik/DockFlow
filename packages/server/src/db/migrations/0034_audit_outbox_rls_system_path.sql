-- expand: audit/outbox RLS policies with the audited system path
-- (rows 9/18/47, database.md §15). audit_events/outbox_events admit
-- a row on the transaction-local app.system_actor='on' system path
-- (outbox relay, system-actor writes), to a workspace member of the
-- row's workspace (app.workspace_id pin honoured), or to the named
-- user on workspace-less rows; system rows (null user/workspace)
-- are system-path only and an unset principal fails closed under a
-- non-owner role. outbox_deliveries scopes through its parent
-- event. ENABLE without FORCE, like migration 0033: the owner
-- connection keeps bypassing until the host role flip (db:roles);
-- FORCE never precedes host role separation. Panel SQL holds no
-- grant on these internal tables, so it cannot reach the system
-- GUC. Verbatim from packages/server/src/db/audit-outbox-rls-sql.ts
-- (db:push applies the same SQL); replay-safe.
do $$
begin
  if exists (select from pg_tables where schemaname = 'public' and tablename = 'audit_events') then
    execute 'alter table public.audit_events enable row level security';
    execute 'drop policy if exists audit_events_member_or_system_all on public.audit_events';
    execute format(
      'create policy audit_events_member_or_system_all on public.audit_events as permissive for all to public using (%s) with check (%s)',
      $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$, $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$);
  end if;
  if exists (select from pg_tables where schemaname = 'public' and tablename = 'outbox_events') then
    execute 'alter table public.outbox_events enable row level security';
    execute 'drop policy if exists outbox_events_member_or_system_all on public.outbox_events';
    execute format(
      'create policy outbox_events_member_or_system_all on public.outbox_events as permissive for all to public using (%s) with check (%s)',
      $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$, $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or ((workspace_id is not null and dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (workspace_id is null and user_id is not null and user_id = nullif(current_setting('app.user_id', true), '')))$expr$);
  end if;
  if exists (select from pg_tables where schemaname = 'public' and tablename = 'outbox_deliveries') then
    execute 'alter table public.outbox_deliveries enable row level security';
    execute 'drop policy if exists outbox_deliveries_member_or_system_all on public.outbox_deliveries';
    execute format(
      'create policy outbox_deliveries_member_or_system_all on public.outbox_deliveries as permissive for all to public using (%s) with check (%s)',
      $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or exists (select 1 from public.outbox_events e where e.id = outbox_deliveries.event_id and ((e.workspace_id is not null and dockflow_private.has_workspace_role(e.workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or e.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (e.workspace_id is null and e.user_id is not null and e.user_id = nullif(current_setting('app.user_id', true), ''))))$expr$, $expr$(select nullif(current_setting('app.system_actor', true), '')) = 'on' or exists (select 1 from public.outbox_events e where e.id = outbox_deliveries.event_id and ((e.workspace_id is not null and dockflow_private.has_workspace_role(e.workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or e.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))) or (e.workspace_id is null and e.user_id is not null and e.user_id = nullif(current_setting('app.user_id', true), ''))))$expr$);
  end if;
end $$;
