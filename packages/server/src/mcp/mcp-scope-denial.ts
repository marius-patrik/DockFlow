import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { normalizeMcpTokenScopes } from './normalize-mcp-token-scopes';
import type { McpToolClass } from './types';

/**
 * Scope gate for one MCP tool call (database.md §22): read tools
 * need the `read` scope, write tools `write`, gated
 * (destructive/secret) tools `delete` — confirmation and host
 * access still apply on top. Interactive and operator sessions
 * carry no `mcpScopes` and are unrestricted by scopes; a per-user
 * token session (`mcp-token:<id>`) with missing or malformed
 * scopes fails closed for every tool class.
 */
export function mcpScopeDenial(
  session: { session?: { id: string } | undefined; mcpScopes?: unknown } | null,
  toolClass: McpToolClass,
): string | null {
  const isToken = session?.session?.id.startsWith('mcp-token:') ?? false;
  if (!isToken) return null;
  let scopes: string[];
  try {
    scopes = normalizeMcpTokenScopes(session?.mcpScopes);
  } catch (error) {
    ignoreCaughtError(
      'mcp scope denial',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return 'MCP token scopes are missing or invalid; mint a new token with explicit scopes';
  }
  const required = toolClass === 'read' ? 'read' : toolClass === 'write' ? 'write' : 'delete';
  if (scopes.includes(required)) return null;
  return `MCP token scope '${required}' required for ${toolClass} tools; this token has: ${scopes.join(', ')}`;
}
