import { sql } from 'drizzle-orm';
import type { AccountErasurePlan, AccountErasureResult, SqlExecutor } from './account-erasure';
import { eraseWorkspaceData } from './erase-workspace-data';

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
