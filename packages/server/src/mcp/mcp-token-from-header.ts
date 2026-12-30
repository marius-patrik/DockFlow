import { isMcpTokenSecret } from './is-mcp-token-secret';

/** Extract a per-user token secret from an Authorization header. */
export function mcpTokenFromHeader(header: string | null): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  const secret = header.slice('Bearer '.length).trim();
  return isMcpTokenSecret(secret) ? secret : null;
}
