import { bigint, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

/**
 * GitHub connection made through the GitHub CLI device flow
 * (`gh auth login --web`, see src/server/github-auth.ts), one per user.
 *
 * This is independent of Better Auth's OAuth provider linking: it works
 * without a registered GitHub OAuth app. `tokenEncrypted` is the gh OAuth
 * token encrypted with the same AES-256-GCM helper as saved database
 * connection passwords (encryptPassword in src/server/db-drivers.ts); it
 * is only ever decrypted server-side and never sent to clients.
 * `scopes` is the comma-separated scope list GitHub reports for the
 * token (x-oauth-scopes header). Integration: re-exported from
 * src/db/schema.ts; run `bun run db:push` to create the table.
 */
export const githubConnections = pgTable('github_connections', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** Numeric GitHub account id from GET /user. */
  githubId: bigint('github_id', { mode: 'number' }),
  login: text('login').notNull(),
  avatarUrl: text('avatar_url'),
  tokenEncrypted: text('token_encrypted').notNull(),
  scopes: text('scopes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type GithubConnection = typeof githubConnections.$inferSelect;
export type NewGithubConnection = typeof githubConnections.$inferInsert;
