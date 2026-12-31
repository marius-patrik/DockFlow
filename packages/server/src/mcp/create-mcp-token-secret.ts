import { randomBytes } from 'node:crypto';
import { MCP_TOKEN_PREFIX } from './token-secret';

export function createMcpTokenSecret(): string {
  return `${MCP_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
}
