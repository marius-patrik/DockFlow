import { sql } from 'drizzle-orm';
import type { AccountErasureWorkspace } from './account-erasure';
import { configuredOwnerEmail } from './configured-owner-email';
import { effectiveAccountRole } from './effective-account-role';

/**
 * Everything account erasure planning needs, read inside the caller's
 * transaction under the account's RLS principal: effective role,
 * other-account count, and every workspace the account owns or
 * belongs to with the member list of the owned ones (transfer
 * candidates). Neighbours' member lists are never read. Shared by
 * the synchronous procedure, its async enqueue twin and the
 * `account.erase` job handler, so all three plan against exactly
 * the same facts — the handler re-reads them at execution time,
 * because ownership and membership may have changed while queued.
 * Null means the account is already gone: the procedures refuse
 * NOT_FOUND, the job completes as an idempotent no-op.
 */
interface SqlExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface AccountErasureContext {
  email: string;
  effectiveRole: string;
  otherAccountCount: number;
  workspaces: AccountErasureWorkspace[];
  membersByWorkspace: Map<string, { userId: string; email: string; role: string }[]>;
}

export async function loadAccountErasureContext(
  tx: SqlExecutor,
  userId: string,
): Promise<AccountErasureContext | null> {
  const accounts = await tx.execute(sql`
    select id, email, role from "user" order by created_at asc, email asc
  `);
  const self = accounts.rows.find((row) => row.id === userId);
  if (!self) return null;
  const email = String(self.email);
  const effectiveRole = effectiveAccountRole(
    { id: userId, email, role: self.role },
    accounts.rows.map((row) => ({
      id: String(row.id),
      email: String(row.email),
      role: row.role,
    })),
    configuredOwnerEmail(),
  );
  const workspaceRows = await tx.execute(sql`
    select distinct w.id, w.slug, w.kind, w.owner_id
    from workspaces w
    left join workspace_members m on m.workspace_id = w.id
    where (w.owner_id = ${userId} or m.user_id = ${userId}) and w.deleted_at is null
    order by w.slug asc
  `);
  const memberRows = await tx.execute(sql`
    select m.workspace_id, m.user_id, m.role, u.email
    from workspace_members m
    join workspaces w on w.id = m.workspace_id
    join "user" u on u.id = m.user_id
    where w.owner_id = ${userId}
    order by u.email asc
  `);
  const membersByWorkspace = new Map<string, { userId: string; email: string; role: string }[]>();
  for (const row of memberRows.rows) {
    const list = membersByWorkspace.get(String(row.workspace_id)) ?? [];
    list.push({ userId: String(row.user_id), email: String(row.email), role: String(row.role) });
    membersByWorkspace.set(String(row.workspace_id), list);
  }
  const workspaces: AccountErasureWorkspace[] = workspaceRows.rows.map((row) => ({
    id: String(row.id),
    slug: String(row.slug),
    kind: String(row.kind),
    ownerId: String(row.owner_id),
    memberIds: (membersByWorkspace.get(String(row.id)) ?? []).map((member) => member.userId),
  }));
  return {
    email,
    effectiveRole,
    otherAccountCount: accounts.rows.length - 1,
    workspaces,
    membersByWorkspace,
  };
}
