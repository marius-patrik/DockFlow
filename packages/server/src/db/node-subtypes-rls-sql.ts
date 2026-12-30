/**
 * RLS for the §1 node subtype tables (PLAN rows 12–13):
 * `documents`, `sheets`, `sheet_tabs`, `sheet_cells`, and
 * `pdf_annotations` (which gains `workspace_id NOT NULL` with its
 * node FK in the same migration). The `node_comments` / `tags` /
 * `node_tags` satellites carry their own policies from migration
 * 0067 (`node-comments-tags-rls-sql.ts`). Each table here carries
 * `workspace_id NOT
 * NULL`, so the tenant shape applies directly: workspace members
 * administer the rows, with the `app.workspace_id` shard pin.
 *
 * Expand phase like the tenant policies: ENABLE without FORCE, the
 * owner connection bypasses until the host role flip, any non-owner
 * NOBYPASSRLS role is bound immediately. Applied by the migration
 * for production and by `db:push` after drizzle-kit. Idempotent:
 * drop-if-exists then create, table-guarded.
 */

export const NODE_SUBTYPE_TABLES = [
  'documents',
  'sheets',
  'sheet_tabs',
  'sheet_cells',
  'pdf_annotations',
] as const;

export const NODE_SUBTYPES_RLS_POLICIES: readonly string[] = NODE_SUBTYPE_TABLES.map(
  (table) => `${table}_tenant_member_all`,
);

const PRINCIPAL = `nullif(current_setting('app.user_id', true), '')`;
const PIN =
  `((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;
const MEMBER = `dockflow_private.has_workspace_role(workspace_id, ${PRINCIPAL}, null) and ${PIN}`;

function policySql(table: string): string {
  const name = `${table}_tenant_member_all`;
  return (
    `if exists (select from pg_tables where schemaname = 'app' and tablename = '${table}') then\n` +
    `  execute 'alter table app.${table} enable row level security';\n` +
    `  execute 'drop policy if exists ${name} on app.${table}';\n` +
    `  execute format('create policy ${name} on app.${table} as permissive ` +
    `for all to public using (%s) with check (%s)', $expr$${MEMBER}$expr$, $expr$${MEMBER}$expr$);\n` +
    `end if;`
  );
}

export const NODE_SUBTYPES_RLS_SQL = `
do $$
begin
${NODE_SUBTYPE_TABLES.map(policySql).join('\n')}
end $$;
`;
