import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** SSH host registry (.agents/notes/plans/ssh-hosts.md). Key/agent auth only. */
export const sshHosts = pgTable(
  'ssh_hosts',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    hostname: text('hostname').notNull(),
    username: text('username'),
    port: integer('port').notNull().default(22),
    identityFile: text('identity_file'),
    proxyJump: text('proxy_jump'),
    defaultPath: text('default_path'),
    sshAlias: text('ssh_alias'),
    authMethod: text('auth_method').notNull().default('agent'),
    credentialItemId: text('credential_item_id'),
    source: text('source').notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('ssh_hosts_uuid_id_idx').on(table.uuidId),
    index('ssh_hosts_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('ssh_hosts', table.workspaceId),
    index('ssh_hosts_user_idx').on(table.userId),
    check('ssh_hosts_port_range', sql`${table.port} between 1 and 65535`),
    check('ssh_hosts_source', sql`${table.source} in ('manual', 'ssh-config')`),
  ],
);
export type SshHost = typeof sshHosts.$inferSelect;
