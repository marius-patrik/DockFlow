import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7PrimaryKey } from '../uuidv7';

/**
 * Host capability grants (anyone programme, TODO row 43): per-account,
 * per-host, per-path read/write grants that replace the single
 * host-access boolean as the precise mechanism. `host` is a host id
 * (`local` for the machine Dockflow runs on, otherwise a registered
 * SSH host id); `path_prefix` is an absolute path prefix on that host.
 * The legacy `user.host_access` boolean remains a full-host grant for
 * compatibility; new grants are scoped. Resolution lives in
 * `src/server/user-workspace-data.ts` + `src/server/host-capability.ts`.
 */
export const HOST_CAPABILITY_ACCESS = ['read', 'write'] as const;
export type HostCapabilityAccess = (typeof HOST_CAPABILITY_ACCESS)[number];

export const hostCapabilityGrants = pgTable(
  'host_capability_grants',
  {
    id: uuidv7PrimaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    host: text('host').notNull(),
    pathPrefix: text('path_prefix').notNull(),
    access: text('access').notNull().default('read'),
    grantedBy: text('granted_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('host_capability_grants_unique_idx').on(table.userId, table.host, table.pathPrefix),
    index('host_capability_grants_user_idx').on(table.userId),
    index('host_capability_grants_granted_by_idx').on(table.grantedBy),
    check('host_capability_grants_access', sql`${table.access} in ('read', 'write')`),
    check('host_capability_grants_host', sql`length(btrim(${table.host})) > 0`),
    check(
      'host_capability_grants_path_prefix',
      sql`${table.pathPrefix} like '/%' or ${table.pathPrefix} ~ '^[A-Za-z]:[\\\\/]'`,
    ),
  ],
);
export type HostCapabilityGrant = typeof hostCapabilityGrants.$inferSelect;
