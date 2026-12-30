/**
 * Share-path RLS policies (database.md §15, rows 9/18/47): the
 * cross-workspace sharing path the tenant membership policy
 * (`db/tenant-rls-sql.ts`) deliberately cannot express. CAD
 * collaboration writers act on another owner's design — a sharee
 * with view/comment/edit/admin, and a guest presenting a public
 * share link — so under a non-owner role the membership policy
 * alone would deny every one of them. These permissive policies
 * stack beside `cad_designs_tenant_member_all` (permissive
 * policies OR together) and admit exactly the share path:
 *
 * - SELECT (`cad_designs_share_select`): the `app.user_id`
 *   principal holds any share role on the row's design (owner is
 *   admin; share matched by user id or account email, the same
 *   rule as `cadCollabRoleFor`), or the transaction presents a
 *   live share-link token hash (`app.share_token_hash`, set by
 *   the guest `openLink` path from the presented token — only
 *   the hash reaches Postgres, as with workspace invites).
 *   Guests read the design + collaboration rows only, never
 *   version snapshots. Revoked/expired links admit nothing;
 *   link password verdicts stay in the procedure, which is the
 *   only surface that returns guest data.
 * - UPDATE (`cad_designs_share_update`): comment-or-above on
 *   the collaboration row (comments, lock, activity), edit-or-
 *   above on the design row, admin on version rows. WITH CHECK
 *   additionally pins `user_id`/`workspace_id` to the stored
 *   row, so a sharee can never transfer ownership or move the
 *   design into their own workspace.
 * - INSERT (`cad_designs_share_insert`): admin creates the
 *   collaboration row, edit-or-above snapshots a version row,
 *   both only under the design owner's `user_id`. No share
 *   DELETE policy: deletion stays owner/workspace-member only.
 *
 * Row kind is derived from the hidden-row name conventions
 * (`__collab__:<id>`, `__version__:<id>:<n>`) by the SECURITY
 * DEFINER helpers in `db/rls-helpers.ts` — a policy subquery on
 * `cad_designs` itself would recurse, and the helpers return
 * only a role/owner, never row data. The `app.workspace_id`
 * shard-key pin is honoured exactly as in the tenant policy: a
 * transaction pinned to one workspace cannot reach a shared
 * design in another. Unset principal and unset token fail
 * closed.
 *
 * Document collaboration needs no share policy: its live room
 * persists nothing, document saves are own-row
 * (`document_states` keyed by the saving user), and guest link
 * serving is not exposed — `document_states` stays
 * membership-only until a server-served document share exists,
 * which then lands with the same token-hash shape.
 *
 * Expand phase like migrations 0029/0030: ENABLE already set by
 * the tenant policy, no FORCE — the owner connection keeps
 * bypassing until the host role flip, any non-owner
 * NOBYPASSRLS role is bound immediately. Applied by migration
 * 0031 for production and by `db:push` after drizzle-kit.
 * Idempotent: drop-if-exists then create, table-guarded.
 */

export const SHARE_RLS_POLICIES: readonly string[] = [
  'cad_designs_share_select',
  'cad_designs_share_update',
  'cad_designs_share_insert',
];

const DESIGN_ID = `dockflow_private.cad_row_design_id(id, name)`;
const ROLE = `dockflow_private.cad_share_role(${DESIGN_ID}, nullif(current_setting('app.user_id', true), ''))`;
const LINK_ROLE = `dockflow_private.cad_link_role(${DESIGN_ID}, nullif(current_setting('app.share_token_hash', true), ''))`;
const PIN =
  `((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;
const IS_COLLAB = `name ~ '^__collab__:[0-9]+$'`;
const IS_VERSION = `name ~ '^__version__:[0-9]+:[0-9]+$'`;

const SELECT_EXPR = `((${ROLE}) is not null or ((${LINK_ROLE}) is not null and not (${IS_VERSION}))) and ${PIN}`;

const UPDATE_EXPR =
  `(((${IS_COLLAB}) and (${ROLE}) in ('comment', 'edit', 'admin')) ` +
  `or ((${IS_VERSION}) and (${ROLE}) = 'admin') ` +
  `or (not (${IS_COLLAB}) and not (${IS_VERSION}) and (${ROLE}) in ('edit', 'admin'))) and ${PIN}`;

const UPDATE_CHECK =
  `${UPDATE_EXPR} and user_id = dockflow_private.cad_row_owner(id) ` +
  `and workspace_id = dockflow_private.cad_row_workspace(id)`;

const INSERT_EXPR =
  `(((${IS_COLLAB}) and (${ROLE}) = 'admin') ` +
  `or ((${IS_VERSION}) and (${ROLE}) in ('edit', 'admin'))) ` +
  `and user_id = dockflow_private.cad_design_owner(${DESIGN_ID}) and ${PIN}`;

export const SHARE_RLS_SQL = `
do $$
begin
  if exists (select from pg_tables where schemaname = 'public' and tablename = 'cad_designs') then
    execute 'alter table public.cad_designs enable row level security';
    execute 'drop policy if exists cad_designs_share_select on public.cad_designs';
    execute format(
      'create policy cad_designs_share_select on public.cad_designs as permissive for select to public using (%s)',
      $expr$${SELECT_EXPR}$expr$);
    execute 'drop policy if exists cad_designs_share_update on public.cad_designs';
    execute format(
      'create policy cad_designs_share_update on public.cad_designs as permissive for update to public using (%s) with check (%s)',
      $expr$${UPDATE_EXPR}$expr$, $expr$${UPDATE_CHECK}$expr$);
    execute 'drop policy if exists cad_designs_share_insert on public.cad_designs';
    execute format(
      'create policy cad_designs_share_insert on public.cad_designs as permissive for insert to public with check (%s)',
      $expr$${INSERT_EXPR}$expr$);
  end if;
end $$;
`;
