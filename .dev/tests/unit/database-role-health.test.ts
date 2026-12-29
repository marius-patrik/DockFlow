import { describe, expect, test } from 'bun:test';
import { classifyRoleHealth } from '../../../packages/server/src/database/classify-role-health';
import { configuredRoleNames } from '../../../packages/server/src/database/configured-role-names';
import { connectionUrlUser } from '../../../packages/server/src/database/connection-url-user';
import type { RoleAttrs } from '../../../packages/server/src/database/role-health-types';

function role(name: string, overrides: Partial<RoleAttrs> = {}): RoleAttrs {
  return {
    name,
    exists: true,
    canLogin: true,
    superuser: false,
    bypassRls: false,
    createRole: false,
    createDb: false,
    replication: false,
    ...overrides,
  };
}

const separatedInput = {
  current: role('dockflow_app'),
  migrator: role('dockflow_migrator'),
  app: role('dockflow_app'),
  panel: role('dockflow_panel', { canLogin: false }),
  ownedTables: 0,
  totalTables: 46,
  migrationUrlUser: 'dockflow_migrator',
  appUrlUser: 'dockflow_app',
};

describe('classifyRoleHealth', () => {
  test('fully separated roles report separated with no warnings', () => {
    expect(classifyRoleHealth(separatedInput)).toEqual({ status: 'separated', warnings: [] });
  });

  test('single superuser owner role is unseparated (today default)', () => {
    const health = classifyRoleHealth({
      ...separatedInput,
      current: role('dockflow', { superuser: true, bypassRls: true }),
      migrator: role('dockflow_migrator', { exists: false, canLogin: false }),
      ownedTables: 46,
      migrationUrlUser: null,
      appUrlUser: 'dockflow',
    });
    expect(health.status).toBe('unseparated');
    expect(health.warnings).toEqual([
      'app-superuser',
      'app-bypass-rls',
      'app-owns-tables',
      'migrator-missing',
      'migration-url-unset',
    ]);
  });

  test('contained app role with incomplete wiring is partial', () => {
    const health = classifyRoleHealth({
      ...separatedInput,
      panel: role('dockflow_panel', { exists: false, canLogin: false }),
      migrationUrlUser: 'dockflow_app',
    });
    expect(health.status).toBe('partial');
    expect(health.warnings).toEqual(['migration-url-same-user', 'panel-missing']);
  });

  test('privileged or login-capable panel role is flagged', () => {
    const health = classifyRoleHealth({
      ...separatedInput,
      panel: role('dockflow_panel', { canLogin: true, bypassRls: true }),
    });
    expect(health.warnings).toEqual(['panel-privileged']);
    expect(health.status).toBe('partial');
  });

  test('migrator equal to app role with owned tables is unseparated', () => {
    const health = classifyRoleHealth({
      ...separatedInput,
      migrator: role('dockflow_app'),
      ownedTables: 3,
    });
    expect(health.status).toBe('unseparated');
    expect(health.warnings).toContain('migrator-same-as-app');
  });
});

describe('configuredRoleNames', () => {
  test('defaults and env overrides', () => {
    expect(configuredRoleNames({})).toEqual({
      migrator: 'dockflow_migrator',
      app: 'dockflow_app',
      panel: 'dockflow_panel',
    });
    expect(configuredRoleNames({ DATABASE_MIGRATOR_ROLE: 'ops_migrator' }).migrator).toBe(
      'ops_migrator',
    );
  });

  test('invalid identifiers fall back instead of reaching SQL', () => {
    expect(
      configuredRoleNames({
        DATABASE_APP_ROLE: 'app; drop table user',
        DATABASE_PANEL_ROLE: '9bad',
      }),
    ).toMatchObject({ app: 'dockflow_app', panel: 'dockflow_panel' });
  });
});

describe('connectionUrlUser', () => {
  test('parses and decodes the username only', () => {
    expect(connectionUrlUser('postgres://dockflow_app:secret@127.0.0.1:5432/dockflow')).toBe(
      'dockflow_app',
    );
    expect(connectionUrlUser('postgres://user%40corp:pw@db.example.com/app')).toBe('user@corp');
  });

  test('unset or invalid URLs yield null', () => {
    expect(connectionUrlUser(undefined)).toBeNull();
    expect(connectionUrlUser('not a url')).toBeNull();
    expect(connectionUrlUser('postgres://127.0.0.1:5432/dockflow')).toBeNull();
  });
});
