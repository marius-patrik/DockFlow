import {
  DEFAULT_MCP_TOKEN_SCOPES,
  type McpTokenScope,
  normalizeMcpTokenScopes,
} from '../mcp/normalize-mcp-token-scopes';

/**
 * OAuth scope parameter (space-separated read/write/delete, the MCP
 * token scopes): absent means least-privilege read-only; an unknown
 * scope fails closed instead of being silently dropped.
 */
export function parseOauthScopes(value: string | null | undefined): McpTokenScope[] {
  if (value === null || value === undefined || value.trim() === '') {
    return [...DEFAULT_MCP_TOKEN_SCOPES];
  }
  return normalizeMcpTokenScopes(value.trim().split(/\s+/));
}
