import { bigint, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

/**
 * GitHub connection (gh device flow, personal access token, or own
 * OAuth app — see packages/server/src/github-auth.ts), one per user.
 *
 * This is independent of Better Auth's OAuth provider linking: it works
 * without a registered GitHub OAuth app. `tokenEncrypted` is the gh OAuth
 * token encrypted with the same AES-256-GCM helper as saved database
 * connection passwords (encryptPassword in packages/server/src/db-drivers.ts); it
 * is only ever decrypted server-side and never sent to clients.
 * `scopes` is the comma-separated scope list GitHub reports for the
 * token (x-oauth-scopes header). Integration: re-exported from
 * packages/client/src/db/schema.ts; run `bun run db:push` to create the table.
 */
export const githubConnections = pgTable('github_connections', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** Numeric GitHub account id from GET /user. */
  githubId: bigint('github_id', { mode: 'number' }),
  login: text('login').notNull(),
  /** Connected host: github.com or a GitHub Enterprise hostname. */
  hostname: text('hostname').notNull().default('github.com'),
  avatarUrl: text('avatar_url'),
  tokenEncrypted: text('token_encrypted').notNull(),
  scopes: text('scopes'),
  /** How the token was obtained: device (gh flow) | pat | oauth. */
  authMethod: text('auth_method').notNull().default('device'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
