import { createHash, randomBytes } from 'node:crypto';

/**
 * Per-user MCP token secrets: `dfmcp_` + 32 random bytes, base64url.
 * The prefix makes leaked secrets greppable and lets auth route
 * per-user tokens before the legacy operator token. Only the SHA-256
 * hash is persisted (see `packages/client/src/db/mcp-token-schema.ts`).
 */
export const MCP_TOKEN_PREFIX = 'dfmcp_';

export function createMcpTokenSecret(): string {
  return `${MCP_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
}

export function isMcpTokenSecret(value: string): boolean {
  return /^dfmcp_[A-Za-z0-9_-]{43}$/.test(value);
}

export function hashMcpToken(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** Non-secret listing identifier: prefix + first 4 secret chars. */
export function mcpTokenPrefix(secret: string): string {
  return `${secret.slice(0, MCP_TOKEN_PREFIX.length + 4)}…`;
}

/** Extract a per-user token secret from an Authorization header. */
export function mcpTokenFromHeader(header: string | null): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  const secret = header.slice('Bearer '.length).trim();
  return isMcpTokenSecret(secret) ? secret : null;
}

/** Fail-closed token-name validation for creation. */
export function validateMcpTokenName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('MCP token name must not be empty');
  if (trimmed.length > 80) throw new Error('MCP token name must be at most 80 characters');
  return trimmed;
}
