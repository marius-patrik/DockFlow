import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

/**
 * One saved Dockview layout per user. `data` is the opaque JSON blob the
 * client produces (Dockview `api.toJSON()` wrapped with a version), stored
 * as-is so the layout format can evolve without migrations.
 */
export const layouts = pgTable('layouts', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;

/**
 * Per-user settings values (flat key/value JSON produced by the settings
 * panel from the `settings.json` schema at the project root). Stored as
 * opaque jsonb so the schema can evolve without migrations.
 */
export const userSettings = pgTable('user_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type UserSettings = typeof userSettings.$inferSelect;

/** Saved Mermaid diagrams, per user. */
export const diagrams = pgTable('diagrams', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  code: text('code').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Diagram = typeof diagrams.$inferSelect;

/** Saved external database connections (Postgres/MySQL/SQLite), per user.
 *  Passwords are AES-256-GCM encrypted server-side, never sent to clients. */
export const dbConnections = pgTable('db_connections', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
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
});

export type DbConnection = typeof dbConnections.$inferSelect;

/**
 * Chat conversations for the Chat panel. `kind` is 'chat' (LiteLLM gateway),
 * 'acp' (coding agent over the Agent Client Protocol, `agentId` = preset id)
 * or 'percy' (file bridge to Percy). `model` is the LiteLLM model name for
 * kind 'chat'. Title starts empty and is auto-filled from the first user
 * message when the client does not set one.
 */
export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default(''),
  model: text('model'),
  kind: text('kind').notNull().default('chat'),
  agentId: text('agent_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Conversation = typeof conversations.$inferSelect;

/**
 * Chat messages. `parts` is the AI SDK UIMessage parts array stored as
 * opaque jsonb so text/tool/reasoning parts round-trip without migrations.
 */
export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  parts: jsonb('parts').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type ChatMessage = typeof chatMessages.$inferSelect;

export * from './browser-schema';
export * from './clipboard-schema';
export * from './document-schema';
export * from './github-auth-schema';
export * from './keychain-schema';
export * from './pdf-schema';
