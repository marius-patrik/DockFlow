import { sql } from 'drizzle-orm';
import { eraseWorkspaceData } from './workspace-data';

/**
 * Account erasure (database.md §2, PLAN row 9 remainder): the hard
 * delete pipeline for one account and its personal workspace.
 *
 * Fail-closed shape, planned purely before any write:
 * - only the account itself, confirmed by re-typing its exact email
 *   (the destructive-confirmation step MCP's two-step gate wraps);
 * - the install owner transfers account ownership first while other
 *   accounts exist, so an install is never left ownerless by erasure;
 * - a shared workspace the account owns is never erased under its
 *   neighbours: with other members it needs an explicit transfer to
 *   an existing member in the same request, otherwise erasure
 *   refuses whole. A sole-member shared workspace has no neighbours
 *   and erases with the account. Memberships in other people's
 *   workspaces simply end.
 *
 * Execution is one transaction: transfers, personal/sole-member
 * workspace hard erasure (the workspace-data registry), neighbour
 * node reparenting (a neighbour's node under the erased account's
 * folder survives at the root instead of cascading), plain-text
 * actor rows with no FK (idempotency keys, verification rows), then
 * the user row — whose cascades destroy sessions, auth accounts,
 * passkeys, two-factor secrets, MCP tokens, Keychain vault/items/
 * shares, service keys and every account-owned row. `audit_events`
 * and `outbox_events` set-null and survive as the trail; blob bytes
 * stay for refcount GC so a blob shared with a neighbour is never
 * erased here (proof: workspace-rls-smoke account-erasure section).
 */

export interface AccountErasureWorkspace {
  id: string;
  slug: string;
  kind: string;
  ownerId: string;
  /** Every member account id, the erasing account included when member. */
  memberIds: readonly string[];
}

export interface AccountErasureTransfer {
  workspaceId: string;
  toUserId: string;
}

export type AccountErasureRefusal =
  | { code: 'email-mismatch' }
  | { code: 'install-owner' }
  | { code: 'shared-workspace-owner'; workspaceId: string; slug: string }
  | { code: 'transfer-target-not-member'; workspaceId: string; slug: string }
  | { code: 'transfer-unknown-workspace'; workspaceId: string };

export interface AccountErasurePlan {
  /** Workspaces hard-erased with the account (personal + sole-member). */
  eraseWorkspaceIds: string[];
  /** Shared workspaces handed to an existing member first. */
  transfers: AccountErasureTransfer[];
  /** Other people's workspaces the account merely leaves. */
  leaveWorkspaceIds: string[];
}

export function planAccountErasure(input: {
  userId: string;
  email: string;
  confirmEmail: string;
  /** Effective account role (bootstrap fallback resolved by caller). */
  effectiveRole: string;
  otherAccountCount: number;
  workspaces: readonly AccountErasureWorkspace[];
  transfers?: readonly AccountErasureTransfer[];
}): { plan: AccountErasurePlan } | { refusals: AccountErasureRefusal[] } {
  const refusals: AccountErasureRefusal[] = [];
  if (input.confirmEmail.trim().toLowerCase() !== input.email.trim().toLowerCase()) {
    refusals.push({ code: 'email-mismatch' });
  }
  if (input.effectiveRole === 'owner' && input.otherAccountCount > 0) {
    refusals.push({ code: 'install-owner' });
  }
  const byId = new Map(input.workspaces.map((workspace) => [workspace.id, workspace]));
  const transfers = new Map<string, string>();
  for (const transfer of input.transfers ?? []) {
    const workspace = byId.get(transfer.workspaceId);
    if (!workspace || workspace.ownerId !== input.userId || workspace.kind === 'personal') {
      refusals.push({ code: 'transfer-unknown-workspace', workspaceId: transfer.workspaceId });
      continue;
    }
    if (transfer.toUserId === input.userId || !workspace.memberIds.includes(transfer.toUserId)) {
      refusals.push({
        code: 'transfer-target-not-member',
        workspaceId: workspace.id,
        slug: workspace.slug,
      });
      continue;
    }
    transfers.set(workspace.id, transfer.toUserId);
  }
  const plan: AccountErasurePlan = { eraseWorkspaceIds: [], transfers: [], leaveWorkspaceIds: [] };
  for (const workspace of input.workspaces) {
    const others = workspace.memberIds.filter((memberId) => memberId !== input.userId);
    if (workspace.ownerId !== input.userId) {
      plan.leaveWorkspaceIds.push(workspace.id);
      continue;
    }
    if (others.length === 0) {
      plan.eraseWorkspaceIds.push(workspace.id);
      continue;
    }
    const toUserId = transfers.get(workspace.id);
    if (!toUserId) {
      refusals.push({
        code: 'shared-workspace-owner',
        workspaceId: workspace.id,
        slug: workspace.slug,
      });
      continue;
    }
    plan.transfers.push({ workspaceId: workspace.id, toUserId });
  }
  return refusals.length > 0 ? { refusals } : { plan };
}

interface SqlExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }>;
}

export interface AccountErasureResult {
  userId: string;
  erasedWorkspaceIds: string[];
  transferredWorkspaceIds: string[];
  leftWorkspaceIds: string[];
  /** Neighbour nodes lifted to the root instead of cascade-deleted. */
  reparentedNeighbourNodes: number;
  /** Rows present immediately before deletion, by surface. */
  counts: {
    sessions: number;
    mcpTokens: number;
    keychainVaults: number;
    keychainItems: number;
    keychainShares: number;
    idempotencyKeys: number;
    verificationRows: number;
  };
}

async function countRows(tx: SqlExecutor, query: ReturnType<typeof sql>): Promise<number> {
  const result = await tx.execute(query);
  return Number(result.rows[0]?.n ?? 0);
}

/**
 * Execute a validated plan in the caller's transaction. Authorization
 * (self + email re-type + plan) is the caller's check in the same
 * transaction, immediately before this runs; the user-row delete is
 * asserted to hit exactly one row.
 */
export async function eraseAccountData(
  tx: SqlExecutor,
  input: { userId: string; email: string; plan: AccountErasurePlan },
): Promise<AccountErasureResult> {
  const { userId, plan } = input;
  const counts = {
    sessions: await countRows(
      tx,
      sql`select count(*)::int as n from session where user_id = ${userId}`,
    ),
    mcpTokens: await countRows(
      tx,
      sql`select count(*)::int as n from mcp_tokens where user_id = ${userId}`,
    ),
    keychainVaults: await countRows(
      tx,
      sql`select count(*)::int as n from keychain_vaults where user_id = ${userId}`,
    ),
    keychainItems: await countRows(
      tx,
      sql`select count(*)::int as n from keychain_items where user_id = ${userId}`,
    ),
    keychainShares: await countRows(
      tx,
      sql`select count(*)::int as n from keychain_shares where user_id = ${userId}`,
    ),
    idempotencyKeys: await countRows(
      tx,
      sql`select count(*)::int as n from idempotency_keys where actor_id = ${userId}`,
    ),
    verificationRows: await countRows(
      tx,
      sql`select count(*)::int as n from verification
          where lower(identifier) in (lower(${userId}), lower(${input.email}))`,
    ),
  };

  // Shared workspaces change hands first: promote the target member,
  // then move owner_id. The erasing account's membership row cascades
  // with the user delete below; neighbours keep workspace and rows.
  for (const transfer of plan.transfers) {
    await tx.execute(sql`
      update workspace_members set role = 'owner'
      where workspace_id = ${transfer.workspaceId} and user_id = ${transfer.toUserId}
    `);
    const moved = await tx.execute(sql`
      update workspaces set owner_id = ${transfer.toUserId}, updated_at = now()
      where id = ${transfer.workspaceId} and owner_id = ${userId}
      returning id
    `);
    if (moved.rows.length !== 1) {
      throw new Error(`account erasure transfer moved ${moved.rows.length} workspace rows`);
    }
  }

  // Personal + sole-member workspaces hard-erase through the shared
  // registry (satellites/outbox under the purge GUC, tenant tables
  // cascade, audit set-nulls, blobs left to refcount GC).
  for (const workspaceId of plan.eraseWorkspaceIds) {
    await eraseWorkspaceData(tx, workspaceId);
  }

  // A neighbour's node filed under the erased account's folder keeps
  // its data at the workspace root; the parent cascade must never
  // reach across owners.
  const reparented = await tx.execute(sql`
    update nodes set parent_id = null, updated_at = now()
    where owner_id <> ${userId}
      and parent_id in (select id from nodes where owner_id = ${userId})
    returning id
  `);

  // Plain-text actor rows carry no FK to cascade through.
  await tx.execute(sql`delete from idempotency_keys where actor_id = ${userId}`);
  await tx.execute(sql`
    delete from verification
    where lower(identifier) in (lower(${userId}), lower(${input.email}))
  `);
  // Outbox payloads are tenant data (workspace erasure deletes them
  // too); audit rows are the surviving trail and only set-null.
  await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
  await tx.execute(sql`delete from outbox_events where user_id = ${userId}`);
  // actor_id is plain text with no FK: null it explicitly so the
  // surviving audit trail carries no erased-account identifier
  // (user_id set-nulls through its FK on the delete below).
  await tx.execute(sql`update audit_events set actor_id = null where actor_id = ${userId}`);

  const deleted = await tx.execute(sql`delete from "user" where id = ${userId} returning id`);
  if (deleted.rows.length !== 1) {
    throw new Error(`account erasure deleted ${deleted.rows.length} user rows`);
  }
  return {
    userId,
    erasedWorkspaceIds: plan.eraseWorkspaceIds,
    transferredWorkspaceIds: plan.transfers.map((transfer) => transfer.workspaceId),
    leftWorkspaceIds: plan.leaveWorkspaceIds,
    reparentedNeighbourNodes: reparented.rows.length,
    counts,
  };
}
