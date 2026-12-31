/**
 * Per-user MCP token secrets: `dfmcp_` + 32 random bytes, base64url.
 * The prefix makes leaked secrets greppable and lets auth route
 * per-user tokens before the legacy operator token. Only the SHA-256
 * hash is persisted (see `packages/server/src/db/mcp-token-schema.ts`).
 */
export const MCP_TOKEN_PREFIX = 'dfmcp_';
