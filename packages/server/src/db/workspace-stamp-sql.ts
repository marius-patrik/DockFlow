import {
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_PARENT_BACKFILL_TABLES,
} from './workspace-backfill-sql';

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
 * Parent-derived children (row 9 expand phase,
 * `WORKSPACE_PARENT_BACKFILL_TABLES`) get the sibling trigger
 * `stamp_workspace_id_from_parent`: their workspace is derived, not
 * chosen, so on INSERT and on UPDATE of `workspace_id`/the parent
 * column the value is (re)stamped from the defining parent row —
 * a writer cannot land a child in a different tenant than its
 * parent, which is exactly the invariant the composite FK will
 * enforce at the flip. The stamp is exact: a parent row that exists
 * stamps its workspace verbatim, including null — a system outbox
 * event forces a null-workspace delivery (ADR-0039), and a child of
 * a not-yet-backfilled parent stays null until the backfill fills
 * it from the converged parent. The one nullable parent
 * (`user_active_host`, null host = Local) falls back to the owner's
 * personal workspace. System-nullable parents additionally get a
 * propagation trigger: their workspace legitimately transitions
 * after children exist (backfill stamp, erasure set-null), and
 * existing children follow it. The children carry no CHECK yet
 * (expand phase).
 *
 * Applied by the checked-in migration and by `bun run db:push`
 * (owner triggers before the push, the full set after it — a
 * database predating the child columns cannot create their
 * triggers), idempotent like the backfill SQL.
 * With the trigger live, contract tables carry a literal
 * `SET NOT NULL` + `DEFAULT NULL` (migration 0038): an omitted
 * `workspace_id` defaults to null, this trigger stamps it, and only
 * then does NOT NULL check the row.
 */
export const WORKSPACE_OWNER_STAMP_SQL = `
SET search_path = app, auth, system, public, pg_temp;
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  row_owner_id text := row_json ->> tg_argv[0];
  personal_id uuid;
begin
  if row_json ->> 'workspace_id' is not null or row_owner_id is null or row_owner_id = '' then
    return new;
  end if;
  select w.id into personal_id from app.workspaces w
  where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if personal_id is null then
    insert into app.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), row_owner_id, 'Personal',
      case when exists (
        select 1 from app.workspaces w
        where w.owner_id = row_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(row_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into personal_id from app.workspaces w
    where w.owner_id = row_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if personal_id is not null then
      insert into app.workspace_members (workspace_id, user_id, role)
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

/**
 * Parent-derived stamp triggers alone (row 9). The owner set above is
 * the shape migration 0019 carries verbatim and the pre-push
 * convergence in `db:push`; this set needs the child `workspace_id`
 * columns to exist, so it applies in the expand migration and after
 * the push.
 */
export const WORKSPACE_PARENT_STAMP_SQL = `
SET search_path = app, auth, system, public, pg_temp;
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

create or replace function dockflow_private.stamp_workspace_id_from_parent() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  row_json jsonb := to_jsonb(new);
  parent_id text := row_json ->> tg_argv[1];
  fallback_owner_id text := case when tg_argv[2] = '' then null
    else row_json ->> tg_argv[2] end;
  derived_id uuid;
  parent_found boolean;
begin
  if parent_id is not null and parent_id <> '' then
    execute format('select workspace_id, true from %I where id = $1', tg_argv[0])
      into derived_id, parent_found using parent_id::bigint;
    if not coalesce(parent_found, false) then
      return new;
    end if;
    return jsonb_populate_record(new, jsonb_build_object('workspace_id', derived_id));
  end if;
  if fallback_owner_id is null or fallback_owner_id = '' then
    return new;
  end if;
  select w.id into derived_id from app.workspaces w
  where w.owner_id = fallback_owner_id and w.kind = 'personal' and w.deleted_at is null
  limit 1;
  if derived_id is null then
    insert into app.workspaces (id, owner_id, name, slug, kind)
    select gen_random_uuid(), fallback_owner_id, 'Personal',
      case when exists (
        select 1 from app.workspaces w
        where w.owner_id = fallback_owner_id and w.slug = 'personal'
      ) then 'personal-' || substr(md5(fallback_owner_id), 1, 8) else 'personal' end,
      'personal'
    on conflict do nothing;
    select w.id into derived_id from app.workspaces w
    where w.owner_id = fallback_owner_id and w.kind = 'personal' and w.deleted_at is null
    limit 1;
    if derived_id is not null then
      insert into app.workspace_members (workspace_id, user_id, role)
      values (derived_id, fallback_owner_id, 'owner')
      on conflict do nothing;
    end if;
  end if;
  if derived_id is null then
    return new;
  end if;
  return jsonb_populate_record(new, jsonb_build_object('workspace_id', derived_id));
end;
$$;

grant execute on function dockflow_private.stamp_workspace_id_from_parent() to public;
${WORKSPACE_PARENT_BACKFILL_TABLES.map(
  ({ table, parentColumn, parentTable, fallbackOwnerColumn }) =>
    `drop trigger if exists ${table}_stamp_workspace_id on ${table};\n` +
    `create trigger ${table}_stamp_workspace_id ` +
    `before insert or update of workspace_id, ${parentColumn}` +
    `${fallbackOwnerColumn ? `, ${fallbackOwnerColumn}` : ''} on ${table} ` +
    `for each row execute function dockflow_private.stamp_workspace_id_from_parent(` +
    `'${parentTable}', '${parentColumn}', '${fallbackOwnerColumn ?? ''}');`,
).join('\n')}

create or replace function dockflow_private.propagate_workspace_id_to_children() returns trigger
language plpgsql
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    execute format('update %I set workspace_id = $1 where %I = $2', tg_argv[0], tg_argv[1])
      using new.workspace_id, new.id;
  end if;
  return new;
end;
$$;

grant execute on function dockflow_private.propagate_workspace_id_to_children() to public;
${WORKSPACE_PARENT_BACKFILL_TABLES.filter(({ systemNullable }) => systemNullable)
  .map(
    ({ table, parentColumn, parentTable }) =>
      `drop trigger if exists ${parentTable}_propagate_workspace_id_to_${table} on ${parentTable};\n` +
      `create trigger ${parentTable}_propagate_workspace_id_to_${table} ` +
      `after update of workspace_id on ${parentTable} ` +
      `for each row execute function dockflow_private.propagate_workspace_id_to_children(` +
      `'${table}', '${parentColumn}');`,
  )
  .join('\n')}
`;

/** Full stamp convergence: owner triggers + parent-derived triggers. */
export const WORKSPACE_STAMP_SQL = `${WORKSPACE_OWNER_STAMP_SQL}${WORKSPACE_PARENT_STAMP_SQL}`;
