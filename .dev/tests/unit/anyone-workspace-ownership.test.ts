// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { capabilityAllows } from '../../../packages/server/src/capability-allows';
import { hostCapabilityGrants } from '../../../packages/server/src/db/tables/host-capability-grants';
import { ensureUserWorkspace } from '../../../packages/server/src/ensure-user-workspace';
import { planAccountOwnershipTransfer } from '../../../packages/server/src/plan-account-ownership-transfer';
import { planWorkspaceOwnershipTransfer } from '../../../packages/server/src/plan-workspace-ownership-transfer';
import { userWorkspaceDirName } from '../../../packages/server/src/user-workspace-dir-name';
import { userWorkspaceRoot } from '../../../packages/server/src/user-workspace-root';
import { validateCapabilityGrant } from '../../../packages/server/src/validate-capability-grant';

describe('per-user workspace data (TODO row 43)', () => {
  test('roots are per-account, deterministic and traversal-proof', () => {
    const env = { DOCKFLOW_USER_WORKSPACE_DIR: '/srv/dockflow/users' };
    const alice = userWorkspaceRoot('alice-id', env);
    const bob = userWorkspaceRoot('../../etc/passwd', env);
    expect(alice.root.startsWith('/srv/dockflow/users/')).toBe(true);
    expect(bob.root.startsWith('/srv/dockflow/users/')).toBe(true);
    expect(alice.root).not.toBe(bob.root);
    expect(userWorkspaceDirName('alice-id')).toMatch(/^[0-9a-f]{32}$/);
    expect(alice.files).toBe(path.join(alice.root, 'files'));
    expect(() => userWorkspaceRoot('x', { DOCKFLOW_USER_WORKSPACE_DIR: 'relative' })).toThrow(
      'must be absolute',
    );
  });

  test('ensure creates root and subdirs at mode 0700', async () => {
    const base = mkdtempSync(path.join(tmpdir(), 'user-ws-'));
    try {
      const dirs = await ensureUserWorkspace('user-1', { DOCKFLOW_USER_WORKSPACE_DIR: base });
      for (const dir of [dirs.root, dirs.files, dirs.data, dirs.cache]) {
        expect(statSync(dir).isDirectory()).toBe(true);
        expect(statSync(dir).mode & 0o777).toBe(0o700);
      }
      const again = await ensureUserWorkspace('user-1', { DOCKFLOW_USER_WORKSPACE_DIR: base });
      expect(again.root).toBe(dirs.root);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test('capability grants resolve per host, path and access', () => {
    const ownRoot = '/srv/dockflow/users/abc';
    const grants = [
      { host: 'local', pathPrefix: '/srv/shared', access: 'read' as const },
      { host: 'nas', pathPrefix: '/media', access: 'write' as const },
    ];
    const ask = (host: string, p: string, access: 'read' | 'write', full = false) =>
      capabilityAllows({ grants, fullHostAccess: full, ownRoot, host, path: p, access });
    expect(ask('local', '/srv/dockflow/users/abc/files/a.txt', 'write')).toBe(true);
    expect(ask('local', '/srv/shared/doc.txt', 'read')).toBe(true);
    expect(ask('local', '/srv/shared/doc.txt', 'write')).toBe(false);
    expect(ask('local', '/srv/shared-evil/doc.txt', 'read')).toBe(false);
    expect(ask('nas', '/media/movie.mkv', 'write')).toBe(true);
    expect(ask('nas', '/media/movie.mkv', 'read')).toBe(true);
    expect(ask('other', '/media/movie.mkv', 'read')).toBe(false);
    expect(ask('local', '/etc/passwd', 'read', true)).toBe(true);
    expect(ask('local', 'relative/path', 'read', true)).toBe(false);
  });

  test('grant validation normalises and rejects relative prefixes', () => {
    expect(
      validateCapabilityGrant({ host: ' local ', pathPrefix: '/srv//shared/', access: 'read' }),
    ).toEqual({ host: 'local', pathPrefix: '/srv/shared', access: 'read' });
    expect(() =>
      validateCapabilityGrant({ host: 'local', pathPrefix: 'srv/shared', access: 'read' }),
    ).toThrow('must be absolute');
  });

  test('grant table is owner-scoped with access checks', () => {
    const config = getTableConfig(hostCapabilityGrants);
    expect(config.name).toBe('host_capability_grants');
    expect(config.checks.map((check) => check.name).sort()).toEqual([
      'host_capability_grants_access',
      'host_capability_grants_host',
      'host_capability_grants_path_prefix',
    ]);
    expect(config.indexes.map((index) => index.config.name).sort()).toEqual([
      'host_capability_grants_granted_by_idx',
      'host_capability_grants_unique_idx',
    ]);
  });
});

describe('ownership transfer (TODO row 45)', () => {
  test('account transfer: owner only, previous owner becomes admin', () => {
    expect(
      planAccountOwnershipTransfer({
        actorId: 'a',
        actorRole: 'owner',
        targetId: 'b',
        targetExists: true,
      }),
    ).toEqual({ fromUserId: 'a', toUserId: 'b', previousOwnerRole: 'admin' });
    expect(() =>
      planAccountOwnershipTransfer({
        actorId: 'a',
        actorRole: 'admin',
        targetId: 'b',
        targetExists: true,
      }),
    ).toThrow('Only the owner');
    expect(() =>
      planAccountOwnershipTransfer({
        actorId: 'a',
        actorRole: 'owner',
        targetId: 'a',
        targetExists: true,
      }),
    ).toThrow('already belongs');
    expect(() =>
      planAccountOwnershipTransfer({
        actorId: 'a',
        actorRole: 'owner',
        targetId: 'ghost',
        targetExists: false,
      }),
    ).toThrow('not found');
  });

  test('workspace transfer: member target, slug clash refused', () => {
    const base = {
      workspaceId: 'ws-1',
      actorId: 'a',
      actorRole: 'owner' as const,
      targetId: 'b',
      targetRole: 'admin' as const,
      slugTakenByTarget: false,
    };
    expect(planWorkspaceOwnershipTransfer(base)).toEqual({
      workspaceId: 'ws-1',
      fromUserId: 'a',
      toUserId: 'b',
      previousOwnerRole: 'admin',
    });
    expect(() => planWorkspaceOwnershipTransfer({ ...base, targetRole: null })).toThrow(
      'existing workspace member',
    );
    expect(() => planWorkspaceOwnershipTransfer({ ...base, slugTakenByTarget: true })).toThrow(
      'already owns a workspace with this slug',
    );
    expect(() => planWorkspaceOwnershipTransfer({ ...base, actorRole: 'admin' })).toThrow(
      'Only the workspace owner',
    );
  });
});
