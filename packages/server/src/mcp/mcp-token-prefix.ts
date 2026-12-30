import { MCP_TOKEN_PREFIX } from './token-secret';

/** Non-secret listing identifier: prefix + first 4 secret chars. */
export function mcpTokenPrefix(secret: string): string {
  return `${secret.slice(0, MCP_TOKEN_PREFIX.length + 4)}…`;
}
