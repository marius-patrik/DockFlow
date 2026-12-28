import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { uuidv7PrimaryKey } from './uuidv7';

/**
 * DB slice 5 foundation (TODO row 118 / issue #322, approved by Patrik
 * 2026-12-28): workspaces + membership + row-level security.
 *
 * `user_id` stays the tenant key on existing tables until the
 * workspace_id backfill slice; these tables are the identity a future
 * `workspace_id` column will reference. RLS is defense-in-depth: the
 * app still filters by owner/member in every query, and Postgres
 * additionally refuses rows outside the transaction-local
 * `app.user_id` setting (see `src/server/workspace-rls.ts`). A
 * transaction that never sets it sees no workspace rows at all —
 * fail-closed, never a silent permissive fallback.
 *
 * Roles are text + CHECK (database-design D-rules), matching the
 * stored account roles from the anyone programme.
 */
export const WORKSPACE_ROLES = ['owner', 'admin', 'member'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

/** Transaction-local GUC carrying the authenticated user id for RLS. */
export const APP_USER_ID_GUC = 'app.user_id';

/** SQL fragment: the RLS principal, empty string when unset. */
export const rlsUserId = sql`nullif(current_setting('app.user_id', true), '')`;

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuidv7PrimaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('workspaces_owner_slug_idx').on(table.ownerId, table.slug),
    index('workspaces_owner_idx').on(table.ownerId),
    check('workspaces_name_nonempty', sql`length(btrim(${table.name})) > 0`),
    check('workspaces_slug_kebab', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    pgPolicy('workspaces_owner_all', {
      as: 'permissive',
      for: 'all',
      to: 'public',
      using: sql`${table.ownerId} = ${rlsUserId}`,
      withCheck: sql`${table.ownerId} = ${rlsUserId}`,
    }),
    pgPolicy('workspaces_member_select', {
      as: 'permissive',
      for: 'select',
      to: 'public',
      using: sql`exists (
        select 1 from workspace_members m
        where m.workspace_id = ${table.id} and m.user_id = ${rlsUserId}
      )`,
    }),
  ],
).enableRLS();

export const workspaceMembers = pgTable(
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
    index('workspace_members_workspace_idx').on(table.workspaceId),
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
      using: sql`exists (
        select 1 from workspace_members m
        where m.workspace_id = ${table.workspaceId}
          and m.user_id = ${rlsUserId}
          and m.role in ('owner', 'admin')
      )`,
      withCheck: sql`exists (
        select 1 from workspace_members m
        where m.workspace_id = ${table.workspaceId}
          and m.user_id = ${rlsUserId}
          and m.role in ('owner', 'admin')
      )`,
    }),
  ],
).enableRLS();

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
