import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { mcpTokens } from '../../../packages/server/src/db/mcp-token-schema';
import { decodeKeysetCursor } from '../../../packages/server/src/decode-keyset-cursor';
import { encodeKeysetCursor } from '../../../packages/server/src/encode-keyset-cursor';
import { mcpScopeDenial } from '../../../packages/server/src/mcp/mcp-scope-denial';
import {
  DEFAULT_MCP_TOKEN_SCOPES,
  normalizeMcpTokenScopes,
} from '../../../packages/server/src/mcp/normalize-mcp-token-scopes';

/**
 * database.md §22: per-user MCP token scopes (read/write/delete)
 * narrow tool classes fail-closed, and list APIs page by keyset
 * cursor instead of OFFSET.
 */
describe('mcp token scopes (§22)', () => {
  test('scopes normalize to canonical order, duplicates collapse', () => {
    expect(normalizeMcpTokenScopes(['delete', 'read', 'read'])).toEqual(['read', 'delete']);
    expect(normalizeMcpTokenScopes(['write'])).toEqual(['write']);
    expect(DEFAULT_MCP_TOKEN_SCOPES).toEqual(['read']);
  });

  test('unknown, empty and non-array scopes fail closed', () => {
    expect(() => normalizeMcpTokenScopes([])).toThrow('non-empty');
    expect(() => normalizeMcpTokenScopes(['admin'])).toThrow('Unknown MCP token scope');
    expect(() => normalizeMcpTokenScopes('read')).toThrow('non-empty');
    expect(() => normalizeMcpTokenScopes(undefined)).toThrow('non-empty');
  });

  test('schema carries a constrained scopes column', () => {
    const config = getTableConfig(mcpTokens);
    expect(config.columns.map((column) => column.name)).toContain('scopes');
    expect(config.checks.map((check) => check.name)).toContain('mcp_tokens_scopes_subset');
  });

  test('read token reads, write and gated tools are denied by name', () => {
    const session = { session: { id: 'mcp-token:tok-1' }, mcpScopes: ['read'] };
    expect(mcpScopeDenial(session, 'read')).toBeNull();
    expect(mcpScopeDenial(session, 'write')).toContain("scope 'write' required");
    expect(mcpScopeDenial(session, 'gated')).toContain("scope 'delete' required");
  });

  test('full-scope token passes every class; interactive sessions unrestricted', () => {
    const token = {
      session: { id: 'mcp-token:tok-2' },
      mcpScopes: ['read', 'write', 'delete'],
    };
    expect(mcpScopeDenial(token, 'read')).toBeNull();
    expect(mcpScopeDenial(token, 'write')).toBeNull();
    expect(mcpScopeDenial(token, 'gated')).toBeNull();
    expect(mcpScopeDenial({ session: { id: 'sess-1' } }, 'gated')).toBeNull();
    expect(mcpScopeDenial(null, 'write')).toBeNull();
  });

  test('token session with missing or malformed scopes fails closed', () => {
    expect(mcpScopeDenial({ session: { id: 'mcp-token:tok-3' } }, 'read')).toContain(
      'missing or invalid',
    );
    expect(
      mcpScopeDenial({ session: { id: 'mcp-token:tok-3' }, mcpScopes: ['root'] }, 'read'),
    ).toContain('missing or invalid');
  });
});

describe('keyset cursor (§22)', () => {
  test('cursor round-trips the sort-key tuple', () => {
    const cursor = { createdAt: '2026-12-29T12:00:00.000Z', id: 'tok-9' };
    expect(decodeKeysetCursor(encodeKeysetCursor(cursor))).toEqual(cursor);
  });

  test('malformed cursors fail closed instead of restarting the page', () => {
    expect(() => decodeKeysetCursor('not-a-cursor!!')).toThrow('Invalid pagination cursor');
    expect(() => decodeKeysetCursor(encodeKeysetCursor({ createdAt: 'nope', id: 'x' }))).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeKeysetCursor(Buffer.from('{"id":"x"}').toString('base64url'))).toThrow(
      'Invalid pagination cursor',
    );
  });
});
