import { WORKSPACE_BACKFILL_TABLES } from './workspace-backfill-sql';

/**
 * Workspace_id stamp trigger (DB slice 5, PLAN row 21, issue #322;
 * expand–contract contract phase). The expand step added nullable
 * `workspace_id` to every workspace-owned table and backfilled
 * existing rows to each owner's personal workspace, but only a few
 * writers dual-write it — the rest would keep producing nulls
 * forever, so `NOT NULL` could never land safely.
 *
 * This trigger is the general mechanism instead of touching every
 * writer: on INSERT (and on UPDATE of `workspace_id`/owner) a null
 * `workspace_id` is stamped with the row owner's personal workspace,
 * creating that workspace (+ owner membership) first when the account
 * predates the backfill or was created after it. An explicit
 * `workspace_id` is preserved untouched — shared-workspace rows keep
 * their workspace, and membership authorization stays with the app /
 * RLS policies, never this trigger. A null owner (system/token audit
 * and outbox rows) stays null by design.
 *
 * SECURITY DEFINER in the private schema, mirroring
 * `db/rls-helpers.ts`: the function owner is the migrator, so stamping
 * works under the non-owner app role once RLS enforcement flips, and
 * the personal-workspace lookup can never resolve to another tenant's
 * workspace because it keys on `owner_id = <row owner>` exactly.
 *
 * Applied by the checked-in migration and by `bun run db:push`
 * (before and after the push), idempotent like the backfill SQL.
 * With the trigger live, contract tables carry a validated
 * `workspace_id is not null` CHECK (modelled in the Drizzle schema);
 * the literal `SET NOT NULL` flip follows once
 * `bun run db:backfill-workspaces` reports zero nulls on the host.
 */
export const WORKSPACE_STAMP_SQL = `
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  row_owner_id text := row_json ->> tg_argv[0];
  personal_id uuid;
begin
  if row_json ->> 'workspace_id' is not null or row_owner_id is null or row_owner_id = '' then
    return new;
  end if;
  select w.id into personal_id from public.workspaces w
  where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if personal_id is null then
    insert into public.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), row_owner_id, 'Personal',
      case when exists (
        select 1 from public.workspaces w
        where w.owner_id = row_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(row_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into personal_id from public.workspaces w
    where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if personal_id is not null then
      insert into public.workspace_members (workspace_id, user_id, role)
      values (personal_id, row_owner_id, 'owner')
      on conflict do nothing;
    end if;
  end if;
  if personal_id is null then
    return new;
  end if;
  return jsonb_populate_record(new, jsonb_build_object('workspace_id', personal_id));
end;
$$;

grant execute on function dockflow_private.stamp_workspace_id() to public;
${WORKSPACE_BACKFILL_TABLES.map(
  ({ table, ownerColumn }) =>
    `drop trigger if exists ${table}_stamp_workspace_id on ${table};\n` +
    `create trigger ${table}_stamp_workspace_id ` +
    `before insert or update of workspace_id, ${ownerColumn} on ${table} ` +
    `for each row execute function dockflow_private.stamp_workspace_id('${ownerColumn}');`,
).join('\n')}
`;
