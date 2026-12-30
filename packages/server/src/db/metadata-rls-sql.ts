/**
 * RLS for the §1 CAD/git metadata tables (PLAN row 17, migration
 * 0053): `cad_projects` and `git_repos` carry `workspace_id NOT NULL`
 * from birth, so the tenant-member shape applies directly;
 * `git_refs` reaches its workspace through its repo row. Expand
 * phase like the tenant policies: ENABLE without FORCE, the owner
 * connection bypasses until the host role flip, any non-owner
 * NOBYPASSRLS role is bound immediately. Applied by migration 0057
 * for production and by `db:push` after drizzle-kit. Idempotent:
 * drop-if-exists then create, table-guarded.
 */

export const METADATA_RLS_POLICIES: readonly string[] = [
  'cad_projects_tenant_member_all',
  'git_repos_tenant_member_all',
  'git_refs_tenant_member_all',
];

const PRINCIPAL = `nullif(current_setting('app.user_id', true), '')`;
const PIN =
  `((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;
const MEMBER = `dockflow_private.has_workspace_role(workspace_id, ${PRINCIPAL}, null) and ${PIN}`;
const REF_MEMBER =
  `exists (select 1 from public.git_repos r where r.node_id = repo_node_id ` +
  `and dockflow_private.has_workspace_role(r.workspace_id, ${PRINCIPAL}, null) ` +
  `and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or r.workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid)))`;

function policySql(table: string, name: string, expr: string): string {
  return (
    `if exists (select from pg_tables where schemaname = 'public' and tablename = '${table}') then\n` +
    `  execute 'alter table public.${table} enable row level security';\n` +
    `  execute 'drop policy if exists ${name} on public.${table}';\n` +
    `  execute format('create policy ${name} on public.${table} as permissive ` +
    `for all to public using (%s) with check (%s)', $expr$${expr}$expr$, $expr$${expr}$expr$);\n` +
    `end if;`
  );
}

export const METADATA_RLS_SQL = `
do $$
begin
${policySql('cad_projects', 'cad_projects_tenant_member_all', MEMBER)}
${policySql('git_repos', 'git_repos_tenant_member_all', MEMBER)}
${policySql('git_refs', 'git_refs_tenant_member_all', REF_MEMBER)}
end $$;
`;
