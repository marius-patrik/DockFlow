import { sql } from 'drizzle-orm';
import { assertWorkspaceDataTable } from './assert-workspace-data-table';
import {
  type SqlExecutor,
  WORKSPACE_DATA_TABLES,
  WORKSPACE_ERASURE_EXPLICIT_TABLES,
  type WorkspaceErasure,
} from './workspace-data';

/**
 * Hard-delete one workspace and every tenant row it owns. Satellite
 * and outbox rows go first (append-only tables need the audited
 * purge GUC), then the workspace row cascades members, invites and
 * every FK'd tenant table; `audit_events` set-nulls and survives as
 * the erasure trail. Blob bytes are content-addressed and may be
 * shared across tenants, so they are left for refcount GC — deleting
 * them here could erase another tenant's files. Authorization and
 * the slug confirmation are the caller's checks, same transaction.
 */
export async function eraseWorkspaceData(
  tx: SqlExecutor,
  workspaceId: string,
): Promise<WorkspaceErasure> {
  const rowCounts: Record<string, number> = {};
  for (const table of WORKSPACE_DATA_TABLES) {
    const name = assertWorkspaceDataTable(table);
    const result = await tx.execute(
      sql`select count(*)::int as n from ${sql.identifier(name)} where workspace_id = ${workspaceId}`,
    );
    rowCounts[name] = Number(result.rows[0]?.n ?? 0);
  }
  await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
  // Audit trail survives anonymized: nulling workspace_id here (with
  // the actor columns) keeps the FK set-null on workspace delete from
  // firing the workspace stamp trigger, which would re-attach the
  // trail to the actor's personal workspace instead of set-null.
  await tx.execute(sql`
    update audit_events set user_id = null, actor_id = null, workspace_id = null
    where workspace_id = ${workspaceId}
  `);
  for (const table of WORKSPACE_ERASURE_EXPLICIT_TABLES) {
    const name = assertWorkspaceDataTable(table);
    await tx.execute(sql`delete from ${sql.identifier(name)} where workspace_id = ${workspaceId}`);
  }
  const deleted = await tx.execute(
    sql`delete from workspaces where id = ${workspaceId} returning id`,
  );
  if (deleted.rows.length !== 1) {
    throw new Error(`workspace erasure deleted ${deleted.rows.length} workspace rows`);
  }
  return { workspaceId, rowCounts };
}
