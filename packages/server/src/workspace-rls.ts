import {
  APP_USER_ID_GUC,
  APP_WORKSPACE_ID_GUC,
  WORKSPACE_ROLES,
  type WorkspaceRole,
} from '@dockflow/client/db/workspace-schema';
import { sql } from 'drizzle-orm';

/**
 * Workspace RLS principal + input validation (TODO row 118).
 *
 * Every transaction that touches workspace-scoped tables must call
 * `setRlsUserId` first; the policies in `workspace-schema.ts` read
 * the transaction-local `app.user_id` GUC and deny everything when it
 * is unset. Validation is fail-closed: bad input throws before any
 * insert, never coerces to a permissive default.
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
