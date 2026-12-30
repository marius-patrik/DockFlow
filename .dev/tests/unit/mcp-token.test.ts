import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { mcpTokens } from '../../../packages/server/src/db/mcp-token-schema';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { createMcpTokenSecret } from '../../../packages/server/src/mcp/create-mcp-token-secret';
import { hashMcpToken } from '../../../packages/server/src/mcp/hash-mcp-token';
import { isMcpTokenSecret } from '../../../packages/server/src/mcp/is-mcp-token-secret';
import { mcpTokenFromHeader } from '../../../packages/server/src/mcp/mcp-token-from-header';
import { mcpTokenPrefix } from '../../../packages/server/src/mcp/mcp-token-prefix';
import { validateMcpTokenName } from '../../../packages/server/src/mcp/validate-mcp-token-name';

describe('per-user MCP tokens (TODO 102)', () => {
  test('secrets are prefixed, unique and hash-only storable', () => {
    const a = createMcpTokenSecret();
    const b = createMcpTokenSecret();
    expect(isMcpTokenSecret(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(hashMcpToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(mcpTokenPrefix(a)).toStartWith('dfmcp_');
    expect(mcpTokenPrefix(a)).toBe(`${a.slice(0, 10)}…`);
  });

  test('header parsing accepts only well-formed per-user secrets', () => {
    const secret = createMcpTokenSecret();
    expect(mcpTokenFromHeader(`Bearer ${secret}`)).toBe(secret);
    expect(mcpTokenFromHeader('Bearer operator-token')).toBeNull();
    expect(mcpTokenFromHeader(secret)).toBeNull();
    expect(mcpTokenFromHeader(null)).toBeNull();
  });

  test('names fail closed', () => {
    expect(validateMcpTokenName('  laptop agent ')).toBe('laptop agent');
    expect(() => validateMcpTokenName('   ')).toThrow();
    expect(() => validateMcpTokenName('x'.repeat(81))).toThrow();
  });

  test('schema is user-scoped with unique hash and lifecycle columns', () => {
    const config = getTableConfig(mcpTokens);
    const columns = config.columns.map((column) => column.name);
    expect(columns).toContain('user_id');
    expect(columns).toContain('token_hash');
    expect(columns).toContain('revoked_at');
    expect(columns).toContain('expires_at');
    expect(columns.filter((c) => c.includes('secret'))).toEqual([]);
    expect(config.indexes.some((index) => index.config.unique)).toBe(true);
  });

  test('token creation/revocation are gated MCP tools', () => {
    expect(classifyTool('mcp.createToken', 'mutation')).toBe('gated');
    expect(classifyTool('mcp.revokeToken', 'mutation')).toBe('gated');
    expect(classifyTool('mcp.listTokens', 'query')).toBe('read');
  });
});
