import type { user } from '../db/auth-schema';

export type UserRow = typeof user.$inferSelect;

export interface TokenBinding {
  mcpScopes?: unknown;
  mcpWorkspaceId?: string;
  mcpWorkspaceRole?: string;
}
