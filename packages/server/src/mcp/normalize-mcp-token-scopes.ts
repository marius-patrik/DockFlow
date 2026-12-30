/**
 * Per-user MCP token scopes (database.md §22): a token carries a
 * non-empty subset of read/write/delete and never exceeds its
 * owner's permissions — scopes only narrow the tool classes the
 * token session may call (enforced in `call-tool.ts`). Unknown,
 * empty or non-array scope sets fail closed; duplicates collapse
 * into canonical read/write/delete order for storage and display.
 */
export type McpTokenScope = 'read' | 'write' | 'delete';

const MCP_TOKEN_SCOPES: readonly McpTokenScope[] = ['read', 'write', 'delete'];

/** Least-privilege default for newly minted tokens. */
export const DEFAULT_MCP_TOKEN_SCOPES: readonly McpTokenScope[] = ['read'];

export function normalizeMcpTokenScopes(input: unknown): McpTokenScope[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error('MCP token scopes must be a non-empty array');
  }
  for (const scope of input) {
    if (!MCP_TOKEN_SCOPES.includes(scope as McpTokenScope)) {
      throw new Error(`Unknown MCP token scope: ${String(scope)}`);
    }
  }
  return MCP_TOKEN_SCOPES.filter((scope) => input.includes(scope));
}
