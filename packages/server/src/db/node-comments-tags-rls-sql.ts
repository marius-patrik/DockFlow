/**
 * RLS for the §1 node comments/tags tables (migration 0057):
 * `node_comments`, `tags`, `node_tags`. Each carries
 * `workspace_id NOT NULL` from birth, so the tenant shape applies
 * directly — workspace members administer the rows — with the narrow
 * paths the sharing model needs stacked as permissive policies:
 *
 * - a comment author reads and updates their own comments even when
 *   the node's workspace is not theirs (they commented via a share);
 * - a share subject (user, or member of the subject workspace) reads
 *   comments/tags on the exact node their live grant names, and a
 *   commenter-or-above subject inserts comments as themselves.
 *   Subtree inheritance is resolved by the app-layer single check
 *   (`node-access.ts`); these policies are the database backstop for
 *   the exact-node grant, never a widening of it.
 *
 * Expand phase like the tenant policies: ENABLE without FORCE, the
 * owner connection bypasses until the host role flip, any non-owner
 * NOBYPASSRLS role is bound immediately. Applied by migration 0057
 * for production and by `db:push` after drizzle-kit. Idempotent:
 * drop-if-exists then create, table-guarded.
 */

export const NODE_COMMENTS_TAGS_RLS_POLICIES: readonly string[] = [
  'node_comments_tenant_member_all',
  'node_comments_author_select',
  'node_comments_author_update',
  'node_comments_share_subject_select',
  'node_comments_share_subject_insert',
  'tags_tenant_member_all',
  'node_tags_tenant_member_all',
  'node_tags_share_subject_select',
];

const PRINCIPAL = `nullif(current_setting('app.user_id', true), '')`;
const PIN =
  `((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;
const MEMBER = `dockflow_private.has_workspace_role(workspace_id, ${PRINCIPAL}, null) and ${PIN}`;
const SHARE_SUBJECT =
  `exists (select from node_shares s where s.node_id = node_id ` +
  `and s.revoked_at is null and (s.expires_at is null or s.expires_at > now()) ` +
  `and (s.subject_user_id = ${PRINCIPAL} ` +
  `or dockflow_private.has_workspace_role(s.subject_workspace_id, ${PRINCIPAL}, null))`;
const SHARE_READER = `${SHARE_SUBJECT})`;
const SHARE_COMMENTER = `${SHARE_SUBJECT} and s.role in ('commenter', 'editor', 'owner'))`;

function policySql(
  table: string,
  name: string,
  command: string,
  using: string,
  withCheck?: string,
): string {
  // Expressions carry single quotes (current_setting('app.user_id')),
  // so they ride format() %s slots with $expr$ dollar-quoting, the
  // tenant-rls-sql.ts shape — never a plain quoted literal.
  const checkClause = withCheck ? ' with check (%s)' : '';
  const args = withCheck
    ? `$expr$${using}$expr$, $expr$${withCheck}$expr$`
    : `$expr$${using}$expr$`;
  // INSERT policies take WITH CHECK only; USING is not valid there.
  const clause = command === 'insert' ? `with check (%s)` : `using (%s)${checkClause}`;
  return (
    `if exists (select from pg_tables where schemaname = 'public' and tablename = '${table}') then\n` +
    `  execute 'alter table public.${table} enable row level security';\n` +
    `  execute 'drop policy if exists ${name} on public.${table}';\n` +
    `  execute format('create policy ${name} on public.${table} as permissive ` +
    `for ${command} to public ${clause}', ${args});\n` +
    `end if;`
  );
}

export const NODE_COMMENTS_TAGS_RLS_SQL = `
do $$
begin
${policySql('node_comments', 'node_comments_tenant_member_all', 'all', MEMBER, MEMBER)}
${policySql('node_comments', 'node_comments_author_select', 'select', `author_id = ${PRINCIPAL}`)}
${policySql(
  'node_comments',
  'node_comments_author_update',
  'update',
  `author_id = ${PRINCIPAL}`,
  `author_id = ${PRINCIPAL}`,
)}
${policySql('node_comments', 'node_comments_share_subject_select', 'select', SHARE_READER)}
${policySql(
  'node_comments',
  'node_comments_share_subject_insert',
  'insert',
  `author_id = ${PRINCIPAL} and ${SHARE_COMMENTER}`,
)}
${policySql('tags', 'tags_tenant_member_all', 'all', MEMBER, MEMBER)}
${policySql('node_tags', 'node_tags_tenant_member_all', 'all', MEMBER, MEMBER)}
${policySql('node_tags', 'node_tags_share_subject_select', 'select', SHARE_READER)}
end $$;
`;
