import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { mcpTokens } from '../../../packages/server/src/db/mcp-token-schema';
import { extractWorkspaceIds } from '../../../packages/server/src/mcp/extract-workspace-ids';
import { mcpWorkspaceDenial } from '../../../packages/server/src/mcp/mcp-workspace-denial';

/**
 * database.md §22: optional workspace binding on per-user MCP
 * tokens. A bound token only reaches its workspace (fail-closed)
 * and dies with the membership — removal or role loss denies the
 * next call, checked live through the injected role lookup.
 */
const BOUND = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function boundSession(role = 'admin') {
  return {
    session: { id: 'mcp-token:tok-1' },
    user: { id: 'user-1' },
    mcpWorkspaceId: BOUND,
    mcpWorkspaceRole: role,
  };
}

describe('mcp token workspace binding (§22)', () => {
  test('schema carries the binding pair with cascade and pair check', () => {
    const config = getTableConfig(mcpTokens);
    const columns = config.columns.map((column) => column.name);
    expect(columns).toContain('workspace_id');
    expect(columns).toContain('workspace_role');
    expect(config.checks.map((check) => check.name)).toContain('mcp_tokens_workspace_binding_pair');
    const workspaceFk = config.foreignKeys.find((fk) =>
      fk.reference().columns.some((column) => column.name === 'workspace_id'),
    );
    expect(workspaceFk?.onDelete).toBe('cascade');
  });

  test('workspace ids are collected at any depth', () => {
    expect(
      extractWorkspaceIds({ workspaceId: BOUND, transfers: [{ workspaceId: OTHER }] }),
    ).toEqual([BOUND, OTHER]);
    expect(extractWorkspaceIds({ nested: { workspace_id: BOUND } })).toEqual([BOUND]);
    expect(extractWorkspaceIds({ name: 'x' })).toEqual([]);
    expect(extractWorkspaceIds(undefined)).toEqual([]);
  });

  test('bound token calling its own workspace passes while membership holds', async () => {
    const lookup = async () => 'admin' as const;
    expect(await mcpWorkspaceDenial(boundSession(), { workspaceId: BOUND }, lookup)).toBeNull();
    // Promotion keeps the token alive; the snapshot is a floor.
    expect(
      await mcpWorkspaceDenial(boundSession('member'), { workspaceId: BOUND }, async () => 'owner'),
    ).toBeNull();
  });

  test('bound token naming another workspace is denied, nested included', async () => {
    const lookup = async () => 'owner' as const;
    expect(await mcpWorkspaceDenial(boundSession(), { workspaceId: OTHER }, lookup)).toContain(
      'cannot access workspace',
    );
    expect(
      await mcpWorkspaceDenial(
        boundSession(),
        { workspaceId: BOUND, transfers: [{ workspaceId: OTHER }] },
        lookup,
      ),
    ).toContain('cannot access workspace');
  });

  test('bound token naming no workspace fails closed', async () => {
    const lookup = async () => 'owner' as const;
    expect(await mcpWorkspaceDenial(boundSession(), {}, lookup)).toContain('names no workspace');
    expect(await mcpWorkspaceDenial(boundSession(), undefined, lookup)).toContain(
      'names no workspace',
    );
  });

  test('membership removal denies the next call', async () => {
    expect(
      await mcpWorkspaceDenial(boundSession(), { workspaceId: BOUND }, async () => null),
    ).toContain('no longer a member');
  });

  test('role loss below the mint-time snapshot denies; lookup failure fails closed', async () => {
    expect(
      await mcpWorkspaceDenial(boundSession('admin'), { workspaceId: BOUND }, async () => 'member'),
    ).toContain('token is dead');
    expect(
      await mcpWorkspaceDenial(boundSession(), { workspaceId: BOUND }, async () => {
        throw new Error('db down');
      }),
    ).toContain('could not be verified');
  });

  test('unbound token, interactive and operator sessions are unrestricted', async () => {
    const lookup = async () => null;
    expect(
      await mcpWorkspaceDenial(
        { session: { id: 'mcp-token:tok-2' }, user: { id: 'user-1' } },
        { workspaceId: OTHER },
        lookup,
      ),
    ).toBeNull();
    expect(
      await mcpWorkspaceDenial({ session: { id: 'sess-1' }, user: { id: 'user-1' } }, {}, lookup),
    ).toBeNull();
    expect(
      await mcpWorkspaceDenial(
        { session: { id: 'mcp-bearer' }, user: { id: 'user-1' } },
        {},
        lookup,
      ),
    ).toBeNull();
    expect(await mcpWorkspaceDenial(null, {}, lookup)).toBeNull();
  });

  test('malformed bindings fail closed', async () => {
    const lookup = async () => 'owner' as const;
    expect(
      await mcpWorkspaceDenial(
        {
          session: { id: 'mcp-token:tok-3' },
          user: { id: 'user-1' },
          mcpWorkspaceId: 'nope',
          mcpWorkspaceRole: 'admin',
        },
        { workspaceId: BOUND },
        lookup,
      ),
    ).toContain('malformed');
    expect(
      await mcpWorkspaceDenial(
        { session: { id: 'mcp-token:tok-3' }, user: { id: 'user-1' }, mcpWorkspaceRole: 'admin' },
        { workspaceId: BOUND },
        lookup,
      ),
    ).toContain('malformed');
    expect(
      await mcpWorkspaceDenial(
        {
          session: { id: 'mcp-token:tok-3' },
          user: { id: 'user-1' },
          mcpWorkspaceId: BOUND,
          mcpWorkspaceRole: 'root',
        },
        { workspaceId: BOUND },
        lookup,
      ),
    ).toContain('malformed');
  });
});
