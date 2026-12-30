import { sql } from 'drizzle-orm';
import { check, index, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { appSchema } from './namespaces';
import { nodes } from './nodes-schema';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaces } from './workspace-schema';

/**
 * Node sharing (database.md §1): `node_shares` grants a role on one
 * node (inherited by its subtree at resolve time) to exactly one
 * subject — a user or a workspace, the exclusive arc the CHECK
 * enforces — and `share_links` is the link subject: a bearer token
 * whose SHA-256 hash alone is stored, expiring and revocable, never
 * granting `owner` (the workspace-invite token discipline). Both
 * carry the node's `workspace_id` explicitly (NOT NULL from birth)
 * so they are tenant-scoped and composite-FK-ready; mechanism in
 * `packages/server/src/node-sharing.ts`, RLS in
 * `packages/server/src/db/node-sharing-rls-sql.ts`.
 */
export const NODE_SHARE_ROLES = ['viewer', 'commenter', 'editor', 'owner'] as const;
export type NodeShareRole = (typeof NODE_SHARE_ROLES)[number];

/** Roles a share link may grant: ownership never travels by link. */
export const SHARE_LINK_ROLES = ['viewer', 'commenter', 'editor'] as const;
export type ShareLinkRole = (typeof SHARE_LINK_ROLES)[number];

export const nodeShares = appSchema.table(
  'node_shares',
  {
    id: uuidv7PrimaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    subjectUserId: text('subject_user_id').references(() => user.id, {
      onDelete: 'cascade',
    }),
    subjectWorkspaceId: uuid('subject_workspace_id').references(() => workspaces.id, {
      onDelete: 'cascade',
    }),
    role: text('role').notNull().default('viewer'),
    grantedBy: text('granted_by').references(() => user.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('node_shares_node_idx').on(table.nodeId),
    index('node_shares_workspace_idx').on(table.workspaceId, table.nodeId),
    index('node_shares_subject_user_idx').on(table.subjectUserId),
    index('node_shares_subject_workspace_idx').on(table.subjectWorkspaceId),
    index('node_shares_granted_by_idx').on(table.grantedBy),
    // One live grant per (node, subject): re-granting updates the row,
    // revoking frees the slot for a fresh grant.
    uniqueIndex('node_shares_live_user_idx')
      .on(table.nodeId, table.subjectUserId)
      .where(sql`${table.revokedAt} is null and ${table.subjectUserId} is not null`),
    uniqueIndex('node_shares_live_workspace_idx')
      .on(table.nodeId, table.subjectWorkspaceId)
      .where(sql`${table.revokedAt} is null and ${table.subjectWorkspaceId} is not null`),
    check(
      'node_shares_exclusive_subject',
      sql`num_nonnulls(${table.subjectUserId}, ${table.subjectWorkspaceId}) = 1`,
    ),
    check('node_shares_role', sql`${table.role} in ('viewer', 'commenter', 'editor', 'owner')`),
    check(
      'node_shares_expiry',
      sql`${table.expiresAt} is null or ${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);

export type NodeShare = typeof nodeShares.$inferSelect;

export const shareLinks = appSchema.table(
  'share_links',
  {
    id: uuidv7PrimaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** SHA-256 hex of the bearer token; plaintext returned once at creation. */
    tokenHash: text('token_hash').notNull(),
    role: text('role').notNull().default('viewer'),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('share_links_token_hash_idx').on(table.tokenHash),
    index('share_links_node_idx').on(table.nodeId),
    index('share_links_workspace_idx').on(table.workspaceId, table.nodeId),
    index('share_links_created_by_idx').on(table.createdBy),
    // Hot subset: links still resolvable (database.md §6 partial indexes).
    index('share_links_live_node_idx')
      .on(table.nodeId, table.expiresAt)
      .where(sql`${table.revokedAt} is null`),
    check('share_links_role', sql`${table.role} in ('viewer', 'commenter', 'editor')`),
    check('share_links_token_hash', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check('share_links_expiry', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export type ShareLink = typeof shareLinks.$inferSelect;
