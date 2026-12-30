import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  pgPolicy,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { appSchema } from './namespaces';
import { uuidv7PrimaryKey } from './uuidv7';

/**
 * DB slice 5 foundation (TODO row 118 / issue #322, approved by the maintainer
 * 2026-12-28): workspaces + membership + row-level security.
 *
 * `user_id` stays the tenant key on existing tables through the
 * workspace_id backfill expand phase (row 27: nullable column +
 * personal-workspace fill, contract `NOT NULL` after dual-write). RLS is defense-in-depth: the
 * app still filters by owner/member in every query, and Postgres
 * additionally refuses rows outside the transaction-local
 * `app.user_id` setting (see `packages/server/src/workspace-rls.ts`). A
 * transaction that never sets it sees no workspace rows at all —
 * fail-closed, never a silent permissive fallback. Membership checks
 * inside policies go through the SECURITY DEFINER helper in
 * `packages/server/src/db/rls-helpers.ts` (a policy subquery on
 * `workspace_members` recurses); the cross-tenant suite is
 * `.dev/scripts/workspace-rls-smoke.ts`.
 *
 * Roles are text + CHECK (database-design D-rules), matching the
 * stored account roles from the anyone programme.
 */
export const WORKSPACE_ROLES = ['owner', 'admin', 'member'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

/** Transaction-local GUC carrying the authenticated user id for RLS. */
export const APP_USER_ID_GUC = 'app.user_id';

/** Transaction-local GUC narrowing RLS to one workspace (the shard key). */
export const APP_WORKSPACE_ID_GUC = 'app.workspace_id';

/**
 * Transaction-local GUC marking the audited system path
 * (`app.system_actor = 'on'`): background jobs (outbox relay) and
 * system-actor audit/outbox writes set it via `setRlsSystemActor`;
 * audit/outbox policies (`db/audit-outbox-rls-sql.ts`) admit system
 * rows only under it. Panel SQL can never reach those tables (the
 * panel role has no grant on internal tables), so the GUC is a
 * forgotten-filter guard, not a privilege boundary against app code.
 */
export const APP_SYSTEM_ACTOR_GUC = 'app.system_actor';

/**
 * Transaction-local GUC carrying the SHA-256 hash of a presented
 * share-link token (CAD guest link, `db/share-rls-sql.ts`): the
 * share-path SELECT policy admits exactly the design whose live
 * link matches the hash, nothing else. Only the hash ever reaches
 * Postgres, mirroring `app.invite_token_hash` for workspace invites.
 */
export const APP_SHARE_TOKEN_HASH_GUC = 'app.share_token_hash';

/** SQL fragment: the RLS principal, empty string when unset. */
export const rlsUserId = sql`nullif(current_setting('app.user_id', true), '')`;

export const workspaces = appSchema
  .table(
    'workspaces',
    {
      id: uuidv7PrimaryKey(),
      ownerId: text('owner_id')
        .notNull()
        .references(() => user.id, { onDelete: 'cascade' }),
      name: text('name').notNull(),
      slug: text('slug').notNull(),
      // 'personal' = the auto-created tenant unit every account owns
      // (database-contracts §2); 'shared' = user-created. Existing rows
      // default to 'shared'; the backfill creates the personal row.
      kind: text('kind').notNull().default('shared'),
      // Logical storage counter (contracts §10 D9: counted, reconciled
      // from file_versions/media_derivatives; limit unset until product call).
      storageBytes: bigint('storage_bytes', { mode: 'number' }).notNull().default(0),
      createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
      updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
      deletedAt: timestamp('deleted_at', { withTimezone: true }),
    },
    (table) => [
      // Live-only slug uniqueness (§11): a soft-deleted workspace frees
      // its slug for reuse; restoring over a reused live slug surfaces
      // the unique violation as a real conflict.
      uniqueIndex('workspaces_owner_slug_idx')
        .on(table.ownerId, table.slug)
        .where(sql`${table.deletedAt} is null`),
      // One live personal workspace per account — the backfill and the
      // runtime ensure both rely on this to stay idempotent under races.
      uniqueIndex('workspaces_personal_owner_idx')
        .on(table.ownerId)
        .where(sql`${table.kind} = 'personal' and ${table.deletedAt} is null`),
      check('workspaces_kind', sql`${table.kind} in ('personal', 'shared')`),
      check('workspaces_storage_bytes_nonnegative', sql`${table.storageBytes} >= 0`),
      check('workspaces_name_nonempty', sql`length(btrim(${table.name})) > 0`),
      check('workspaces_slug_kebab', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
      pgPolicy('workspaces_owner_all', {
        as: 'permissive',
        for: 'all',
        to: 'public',
        using: sql`${table.ownerId} = ${rlsUserId}`,
        withCheck: sql`${table.ownerId} = ${rlsUserId}`,
      }),
      // Ownership transfer: the current owner (USING) may hand the row
      // to an account already promoted to owner-role member in the same
      // transaction (WITH CHECK via the definer helper). Without this,
      // workspaces_owner_all's WITH CHECK (owner_id = principal) makes
      // transfer impossible under a non-owner app role.
      pgPolicy('workspaces_owner_transfer', {
        as: 'permissive',
        for: 'update',
        to: 'public',
        using: sql`${table.ownerId} = ${rlsUserId}`,
        withCheck: sql`dockflow_private.has_workspace_role(${table.id}, ${table.ownerId}, array['owner'])`,
      }),
      pgPolicy('workspaces_member_select', {
        as: 'permissive',
        for: 'select',
        to: 'public',
        // Membership is answered by the SECURITY DEFINER helper
        // (packages/server/src/db/rls-helpers.ts): querying workspace_members
        // from a policy recurses infinitely under a non-owner role.
        using: sql`dockflow_private.has_workspace_role(${table.id}, ${rlsUserId}, null)`,
      }),
    ],
  )
  .enableRLS();

export const workspaceMembers = appSchema
  .table(
    'workspace_members',
    {
      workspaceId: uuid('workspace_id')
        .notNull()
        .references(() => workspaces.id, { onDelete: 'cascade' }),
      userId: text('user_id')
        .notNull()
        .references(() => user.id, { onDelete: 'cascade' }),
      role: text('role').notNull().default('member'),
      createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
      primaryKey({ columns: [table.workspaceId, table.userId] }),
      index('workspace_members_user_idx').on(table.userId),
      check('workspace_members_role', sql`${table.role} in ('owner', 'admin', 'member')`),
      pgPolicy('workspace_members_self_select', {
        as: 'permissive',
        for: 'select',
        to: 'public',
        using: sql`${table.userId} = ${rlsUserId}`,
      }),
      pgPolicy('workspace_members_admin_all', {
        as: 'permissive',
        for: 'all',
        to: 'public',
        using: sql`dockflow_private.has_workspace_role(${table.workspaceId}, ${rlsUserId}, array['owner', 'admin'])`,
        withCheck: sql`dockflow_private.has_workspace_role(${table.workspaceId}, ${rlsUserId}, array['owner', 'admin'])`,
      }),
      // First membership row: the workspace owner enrols themselves at
      // creation, and an invitee enrols themselves after claiming an
      // invite (accepted_by = principal). Knowing a workspace UUID is
      // never enough to join it.
      pgPolicy('workspace_members_self_insert', {
        as: 'permissive',
        for: 'insert',
        to: 'public',
        withCheck: sql`${table.userId} = ${rlsUserId} and (
        exists (
          select 1 from workspaces w
          where w.id = ${table.workspaceId} and w.owner_id = ${rlsUserId}
        )
        or exists (
          select 1 from workspace_invites i
          where i.workspace_id = ${table.workspaceId}
            and i.accepted_by = ${rlsUserId}
            and i.accepted_at is not null
        )
      )`,
      }),
    ],
  )
  .enableRLS();

/**
 * Workspace invites (TODO row 102 anyone programme): single-use,
 * expiring tokens an owner/admin issues to bring another account
 * into a workspace at admin/member role. Only the SHA-256 hash is
 * stored; the plaintext token is returned once at creation. An
 * invite can never grant `owner` — ownership moves only through an
 * explicit transfer, never through a shareable link. When `email`
 * is set, only the account with that email may accept.
 */
export const WORKSPACE_INVITE_ROLES = ['admin', 'member'] as const;
export type WorkspaceInviteRole = (typeof WORKSPACE_INVITE_ROLES)[number];

export const workspaceInvites = appSchema
  .table(
    'workspace_invites',
    {
      id: uuidv7PrimaryKey(),
      workspaceId: uuid('workspace_id')
        .notNull()
        .references(() => workspaces.id, { onDelete: 'cascade' }),
      email: text('email'),
      role: text('role').notNull().default('member'),
      tokenHash: text('token_hash').notNull(),
      createdBy: text('created_by')
        .notNull()
        .references(() => user.id, { onDelete: 'cascade' }),
      expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
      acceptedAt: timestamp('accepted_at', { withTimezone: true }),
      acceptedBy: text('accepted_by').references(() => user.id, { onDelete: 'set null' }),
      revokedAt: timestamp('revoked_at', { withTimezone: true }),
      createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
      uniqueIndex('workspace_invites_token_hash_idx').on(table.tokenHash),
      index('workspace_invites_workspace_idx').on(table.workspaceId),
      index('workspace_invites_email_idx').on(table.email),
      index('workspace_invites_created_by_idx').on(table.createdBy),
      index('workspace_invites_accepted_by_idx').on(table.acceptedBy),
      // Hot subset: invites still claimable (database.md §6 partial indexes).
      index('workspace_invites_pending_idx')
        .on(table.workspaceId, table.expiresAt)
        .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
      check('workspace_invites_role', sql`${table.role} in ('admin', 'member')`),
      check('workspace_invites_token_hash', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
      check(
        'workspace_invites_email',
        sql`${table.email} is null or (${table.email} = lower(${table.email}) and position('@' in ${table.email}) > 1)`,
      ),
      check('workspace_invites_expiry', sql`${table.expiresAt} > ${table.createdAt}`),
      pgPolicy('workspace_invites_admin_all', {
        as: 'permissive',
        for: 'all',
        to: 'public',
        using: sql`dockflow_private.has_workspace_role(${table.workspaceId}, ${rlsUserId}, array['owner', 'admin'])`,
        withCheck: sql`dockflow_private.has_workspace_role(${table.workspaceId}, ${rlsUserId}, array['owner', 'admin'])`,
      }),
      // Invite acceptance: the invitee is not a member yet, so the only
      // row they can see or claim is the one whose token hash they
      // presented (set transaction-locally by the accept procedure).
      pgPolicy('workspace_invites_token_select', {
        as: 'permissive',
        for: 'select',
        to: 'public',
        using: sql`${table.tokenHash} = nullif(current_setting('app.invite_token_hash', true), '')`,
      }),
      pgPolicy('workspace_invites_token_claim', {
        as: 'permissive',
        for: 'update',
        to: 'public',
        using: sql`${table.tokenHash} = nullif(current_setting('app.invite_token_hash', true), '')`,
        withCheck: sql`${table.tokenHash} = nullif(current_setting('app.invite_token_hash', true), '')`,
      }),
    ],
  )
  .enableRLS();

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type WorkspaceInvite = typeof workspaceInvites.$inferSelect;
