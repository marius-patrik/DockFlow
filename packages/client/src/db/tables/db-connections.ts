import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { appSchema } from '../namespaces';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn } from '../workspace-id-column';

/** Saved external database connections (Postgres/MySQL/SQLite), per user.
 *  Passwords are AES-256-GCM encrypted server-side, never sent to clients. */
export const dbConnections = appSchema.table(
  'db_connections',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    name: text('name').notNull(),
    engine: text('engine').notNull(),
    host: text('host'),
    port: integer('port'),
    database: text('database'),
    username: text('username'),
    passwordEncrypted: text('password_encrypted'),
    ssl: boolean('ssl').notNull().default(false),
    filePath: text('file_path'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('db_connections_uuid_id_idx').on(table.uuidId),
    index('db_connections_workspace_idx').on(table.workspaceId, table.userId),
    // Keyset list order (database.md §22): (name, id) asc per user.
    index('db_connections_user_idx').on(table.userId, table.name, table.id),
    check('db_connections_engine', sql`${table.engine} in ('postgres', 'mysql', 'sqlite')`),
  ],
);

export type DbConnection = typeof dbConnections.$inferSelect;
