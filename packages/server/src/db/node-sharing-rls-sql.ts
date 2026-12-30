/**
 * RLS for the §1 participants/sharing tables (migration 0052):
 * `conversation_participants`, `node_shares`, `share_links`. Each
 * carries `workspace_id NOT NULL` from birth, so the tenant shape
 * applies directly — workspace members administer the rows — with
 * the narrow read paths the sharing model itself needs stacked as
 * permissive SELECT policies:
 *
 * - a participant reads and updates their own row (cursor/mute)
 *   even when the conversation's workspace is not theirs;
 * - a share subject (user, or member of the subject workspace)
 *   reads the grant that names them, nothing else;
 * - a presented share-link token hash (`app.share_token_hash`,
 *   only the hash reaches Postgres) reads exactly its link row.
 *
 * Expand phase like the tenant policies: ENABLE without FORCE, the
 * owner connection bypasses until the host role flip, any non-owner
 * NOBYPASSRLS role is bound immediately. Applied by migration 0052
 * for production and by `db:push` after drizzle-kit. Idempotent:
 * drop-if-exists then create, table-guarded.
 */

export const NODE_SHARING_RLS_POLICIES: readonly string[] = [
  'conversation_participants_tenant_member_all',
  'conversation_participants_self_select',
  'conversation_participants_self_update',
  'node_shares_tenant_member_all',
  'node_shares_subject_select',
  'share_links_tenant_member_all',
  'share_links_token_select',
];

const PRINCIPAL = `nullif(current_setting('app.user_id', true), '')`;
const PIN =
  `((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null ` +
  `or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))`;
const MEMBER = `dockflow_private.has_workspace_role(workspace_id, ${PRINCIPAL}, null) and ${PIN}`;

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
  return (
    `if exists (select from pg_tables where schemaname = 'public' and tablename = '${table}') then\n` +
    `  execute 'alter table public.${table} enable row level security';\n` +
    `  execute 'drop policy if exists ${name} on public.${table}';\n` +
    `  execute format('create policy ${name} on public.${table} as permissive ` +
    `for ${command} to public using (%s)${checkClause}', ${args});\n` +
    `end if;`
  );
}

export const NODE_SHARING_RLS_SQL = `
do $$
begin
${policySql('conversation_participants', 'conversation_participants_tenant_member_all', 'all', MEMBER, MEMBER)}
${policySql('conversation_participants', 'conversation_participants_self_select', 'select', `user_id = ${PRINCIPAL}`)}
${policySql('conversation_participants', 'conversation_participants_self_update', 'update', `user_id = ${PRINCIPAL}`, `user_id = ${PRINCIPAL}`)}
${policySql('node_shares', 'node_shares_tenant_member_all', 'all', MEMBER, MEMBER)}
${policySql(
  'node_shares',
  'node_shares_subject_select',
  'select',
  `subject_user_id = ${PRINCIPAL} or dockflow_private.has_workspace_role(subject_workspace_id, ${PRINCIPAL}, null)`,
)}
${policySql('share_links', 'share_links_tenant_member_all', 'all', MEMBER, MEMBER)}
${policySql(
  'share_links',
  'share_links_token_select',
  'select',
  `token_hash = nullif(current_setting('app.share_token_hash', true), '')`,
)}
end $$;
`;

/**
 * Owner-participant backfill (migration 0052 carries the same
 * statement for production): every existing conversation gains its
 * owner's participant row carrying the owner's read cursor.
 * Idempotent — existing participant rows are untouched.
 */
export const CONVERSATION_PARTICIPANT_BACKFILL_SQL = `
insert into conversation_participants
  (conversation_id, user_id, workspace_id, role, last_read_seq)
select c.id, c.user_id, c.workspace_id, 'owner', c.last_read_seq
from conversations c
on conflict (conversation_id, user_id) do nothing;
`;
