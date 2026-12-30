import type { RlsContext } from '@dockflow/client/db/rls-context';
import { runWithRlsContext } from '@dockflow/client/db/run-with-rls-context';
import { validateRlsContext } from '@dockflow/client/db/validate-rls-context';
import {
  APP_SHARE_TOKEN_HASH_GUC,
  APP_SYSTEM_ACTOR_GUC,
  APP_USER_ID_GUC,
  APP_WORKSPACE_ID_GUC,
  WORKSPACE_ROLES,
  type WorkspaceRole,
} from '@dockflow/client/db/workspace-schema';
import { sql } from 'drizzle-orm';

/**
 * Workspace RLS principal + input validation (TODO row 118).
 *
 * Every statement that touches workspace-scoped tables runs under
 * an RLS context: verified entry points establish it ambiently
 * (`runWithRlsContext`, re-exported below — `protectedProcedure`
 * for the session user) and the pool stamps it transaction-locally
 * on every statement/transaction; explicit transactions use
 * `withWorkspace`/`withSystemActor`/`setRlsContext` here, which
 * override the ambient context inside their transaction. Policies
 * read the transaction-local `app.user_id` GUC and deny everything
 * when it is unset. Validation is fail-closed: bad input throws
 * before any insert, never coerces to a permissive default.
 */

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface WorkspaceInput {
  ownerId: string;
  name: string;
  slug: string;
}

export function validateWorkspaceInput(input: WorkspaceInput): WorkspaceInput {
  const ownerId = input.ownerId.trim();
  const name = input.name.trim();
  const slug = input.slug.trim();
  if (!ownerId) throw new Error('Workspace ownerId must not be empty');
  if (!name) throw new Error('Workspace name must not be empty');
  if (name.length > 120) throw new Error('Workspace name exceeds 120 characters');
  if (!SLUG_RE.test(slug)) {
    throw new Error(`Workspace slug must be kebab-case, got: ${JSON.stringify(slug)}`);
  }
  return { ownerId, name, slug };
}

export function validateWorkspaceRole(role: string): WorkspaceRole {
  if ((WORKSPACE_ROLES as readonly string[]).includes(role)) return role as WorkspaceRole;
  throw new Error(
    `Workspace role must be one of ${WORKSPACE_ROLES.join('/')}, got: ${JSON.stringify(role)}`,
  );
}

/**
 * Set the transaction-local share-link token hash for the guest
 * path: the `cad_designs_share_select` policy exposes exactly the
 * design whose live link matches the presented token's hash.
 */
export async function setRlsShareTokenHash(tx: TxExecutor, tokenHash: string): Promise<void> {
  const hash = tokenHash.trim();
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('RLS share token hash must be sha256 hex');
  await tx.execute(sql`select set_config(${APP_SHARE_TOKEN_HASH_GUC}, ${hash}, true)`);
}

/** Role hierarchy check: owner > admin > member. */
export function workspaceRoleAtLeast(role: WorkspaceRole, minimum: WorkspaceRole): boolean {
  return WORKSPACE_ROLES.indexOf(role) <= WORKSPACE_ROLES.indexOf(minimum);
}

interface TxExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<unknown>;
}

/**
 * Set the transaction-local RLS principal. `is_local = true` scopes
 * it to the current transaction, so a pooled connection can never
 * leak one user's principal into the next request.
 */
export async function setRlsUserId(tx: TxExecutor, userId: string): Promise<void> {
  const principal = userId.trim();
  if (!principal) throw new Error('RLS user id must not be empty');
  await tx.execute(sql`select set_config(${APP_USER_ID_GUC}, ${principal}, true)`);
}

/**
 * Set the transaction-local invite-token hash for invite acceptance:
 * the `workspace_invites_token_*` policies expose exactly the invite
 * whose hash the caller presented, nothing else.
 */
export async function setRlsInviteTokenHash(tx: TxExecutor, tokenHash: string): Promise<void> {
  const hash = tokenHash.trim();
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('RLS invite token hash must be sha256 hex');
  await tx.execute(sql`select set_config('app.invite_token_hash', ${hash}, true)`);
}

/**
 * Set the transaction-local workspace (shard-key) context. Tenant
 * policies (`db/tenant-rls-sql.ts`) require membership via
 * `app.user_id` and, when this GUC is set, additionally pin every
 * row to this workspace — a transaction serving one workspace can
 * never touch another's rows even if a query forgets its filter.
 * Fail-closed: a non-uuid value throws before executing.
 */
export async function setRlsWorkspaceId(tx: TxExecutor, workspaceId: string): Promise<void> {
  const id = workspaceId.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('RLS workspace id must be a uuid');
  }
  await tx.execute(sql`select set_config(${APP_WORKSPACE_ID_GUC}, ${id}, true)`);
}

/**
 * Per-transaction RLS context (database.md §15): the verified
 * principal, the optional workspace shard-key pin, and the audited
 * system path for background jobs. `withWorkspace` /
 * `withSystemActor` are the sanctioned entry points — tenant id
 * comes from the verified session (or the outbox event being
 * delivered), never from request input, and every GUC is
 * transaction-local so a pooled connection leaks nothing.
 */
export type { RlsContext };
export { runWithRlsContext };

/**
 * Mark this transaction as the audited system path
 * (`app.system_actor = 'on'`). Audit/outbox policies admit system
 * rows (null workspace/user) and the relay's claim/complete updates
 * only under it; tenant-table policies ignore it, so it never widens
 * tenant access. Background/system code only — request handlers run
 * as their verified user via `withWorkspace`.
 */
export async function setRlsSystemActor(tx: TxExecutor): Promise<void> {
  await tx.execute(sql`select set_config(${APP_SYSTEM_ACTOR_GUC}, 'on', true)`);
}

/**
 * Apply a whole RLS context in one statement. Validation is
 * fail-closed and happens before executing: an empty principal or a
 * non-uuid workspace throws and sets nothing. A context naming
 * neither a user nor the system path is refused — a transaction
 * must say who it is.
 */
export async function setRlsContext(tx: TxExecutor, context: RlsContext): Promise<void> {
  const { userId, workspaceId, systemActor, shareTokenHash } = validateRlsContext(context);
  const parts = [
    userId ? sql`set_config(${APP_USER_ID_GUC}, ${userId}, true)` : null,
    workspaceId ? sql`set_config(${APP_WORKSPACE_ID_GUC}, ${workspaceId}, true)` : null,
    systemActor ? sql`set_config(${APP_SYSTEM_ACTOR_GUC}, 'on', true)` : null,
    shareTokenHash ? sql`set_config(${APP_SHARE_TOKEN_HASH_GUC}, ${shareTokenHash}, true)` : null,
  ].filter((part) => part !== null);
  await tx.execute(sql`select ${sql.join(parts, sql`, `)}`);
}

interface TransactionalDb<Tx extends TxExecutor> {
  transaction: <T>(run: (tx: Tx) => Promise<T>) => Promise<T>;
}

/**
 * Run `run` in a transaction carrying the verified user's RLS
 * context (plus the workspace pin when the work serves one
 * workspace), ambiently and transaction-locally. This is the
 * per-transaction GUC wiring tenant and audit/outbox policies key
 * on; FORCE flips with the host role separation.
 */
export async function withWorkspace<Tx extends TxExecutor, T>(
  db: TransactionalDb<Tx>,
  context: RlsContext & { userId: string },
  run: (tx: Tx) => Promise<T>,
): Promise<T> {
  return runWithRlsContext(context, () =>
    db.transaction(async (tx) => {
      await setRlsContext(tx, context);
      return run(tx);
    }),
  );
}

/**
 * Run `run` in a transaction on the audited system path, optionally
 * narrowed to one event's user/workspace (the outbox relay sets the
 * delivered event's context so consumer effects stay inside that
 * tenant). System GUC alone never opens tenant tables.
 */
export async function withSystemActor<Tx extends TxExecutor, T>(
  db: TransactionalDb<Tx>,
  run: (tx: Tx) => Promise<T>,
  context: Omit<RlsContext, 'systemActor'> = {},
): Promise<T> {
  const full = { ...context, systemActor: true };
  return runWithRlsContext(full, () =>
    db.transaction(async (tx) => {
      await setRlsContext(tx, full);
      return run(tx);
    }),
  );
}
