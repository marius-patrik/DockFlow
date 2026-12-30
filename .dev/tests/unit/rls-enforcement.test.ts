import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { classifyRlsEnforcement } from '../../../packages/server/src/database/classify-rls-enforcement';
import { INTERNAL_TABLES } from '../../../packages/server/src/database/internal-tables';
import { resolveRlsEnforcement } from '../../../packages/server/src/database/resolve-rls-enforcement';
import type { RlsEnforcementFacts } from '../../../packages/server/src/database/rls-enforcement-types';
import type { RoleAttrs } from '../../../packages/server/src/database/role-health-types';
import { sideDatabaseUrlBlockers } from '../../../packages/server/src/database/side-database-url-blockers';
import {
  DEFAULT_RLS_ROLE_NAMES,
  rlsEnforcementSql,
} from '../../../packages/server/src/db/rls-enforcement-sql';
import { buildRoleUrl } from '../../scripts/build-role-url';
import { parseDbRolesArgs } from '../../scripts/parse-db-roles-args';
import { readEnvValue } from '../../scripts/read-env-value';
import { redactUrl } from '../../scripts/redact-url';
import { updateEnvText } from '../../scripts/update-env-text';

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

const enforcedFacts: RlsEnforcementFacts = {
  current: role('dockflow_app'),
  migrator: role('dockflow_migrator', { bypassRls: true }),
  app: role('dockflow_app'),
  panel: role('dockflow_panel', { canLogin: false }),
  ownedTables: 0,
  totalTables: 62,
  tablesWithoutDml: [],
  panelMember: true,
  rlsTables: ['workspaces', 'workspace_members', 'workspace_invites'].map((name) => ({
    name,
    exists: true,
    enabled: true,
    forced: true,
    policies: 3,
  })),
};

describe('resolveRlsEnforcement', () => {
  test('defaults to warn, accepts the three modes case-insensitively', () => {
    expect(resolveRlsEnforcement({})).toBe('warn');
    expect(resolveRlsEnforcement({ DATABASE_RLS_ENFORCEMENT: ' enforce ' })).toBe('enforce');
    expect(resolveRlsEnforcement({ DATABASE_RLS_ENFORCEMENT: 'OFF' })).toBe('off');
    expect(resolveRlsEnforcement({ DATABASE_RLS_ENFORCEMENT: 'warn' })).toBe('warn');
  });

  test('a typo throws instead of silently downgrading enforce', () => {
    expect(() => resolveRlsEnforcement({ DATABASE_RLS_ENFORCEMENT: 'enfroce' })).toThrow(
      'must be off, warn or enforce',
    );
  });
});

describe('classifyRlsEnforcement', () => {
  test('non-owner app role with FORCE RLS is enforced', () => {
    expect(classifyRlsEnforcement(enforcedFacts, 'enforce')).toEqual({
      mode: 'enforce',
      enforced: true,
      blockers: [],
      details: [],
    });
  });

  test('legacy single superuser owner role names every bypass reason', () => {
    const result = classifyRlsEnforcement(
      {
        ...enforcedFacts,
        current: role('dockflow', { superuser: true, bypassRls: true, createRole: true }),
        migrator: role('dockflow_migrator', { exists: false, canLogin: false }),
        panel: role('dockflow_panel', { exists: false, canLogin: false }),
        ownedTables: 62,
        panelMember: false,
        rlsTables: enforcedFacts.rlsTables.map((t) => ({ ...t, forced: false })),
      },
      'warn',
    );
    expect(result.enforced).toBe(false);
    expect(result.blockers).toEqual([
      'app-role-mismatch',
      'app-superuser',
      'app-bypass-rls',
      'app-create-role',
      'app-owns-tables',
      'migrator-missing',
      'panel-missing',
      'rls-not-forced',
    ]);
    expect(result.details.join(' ')).toContain('dockflow owns 62/62');
  });

  test('missing DML, panel membership and policies block enforcement', () => {
    const result = classifyRlsEnforcement(
      {
        ...enforcedFacts,
        tablesWithoutDml: ['user_settings'],
        panelMember: false,
        migrator: role('dockflow_migrator'),
        rlsTables: enforcedFacts.rlsTables.map((t, i) => (i === 0 ? { ...t, policies: 0 } : t)),
      },
      'enforce',
    );
    expect(result.blockers).toEqual([
      'app-missing-dml',
      'migrator-bypasses-missing',
      'panel-not-member',
      'rls-no-policies',
    ]);
  });
});

describe('rlsEnforcementSql', () => {
  test('grants DML to app/panel, revokes internal tables from panel, forces RLS', () => {
    const sql = rlsEnforcementSql(DEFAULT_RLS_ROLE_NAMES);
    expect(sql).toContain(
      'grant select, insert, update, delete on all tables in schema app, auth, system to "dockflow_app"',
    );
    expect(sql).toContain('grant "dockflow_panel" to "dockflow_app"');
    expect(sql).toContain('force row level security');
    for (const table of INTERNAL_TABLES) {
      expect(sql).toContain(`'${table}'`);
    }
  });

  test('custom role names are used and invalid names rejected', () => {
    const sql = rlsEnforcementSql({ migrator: 'ops_mig', app: 'ops_app', panel: 'ops_panel' });
    expect(sql).toContain('"ops_app"');
    expect([...new Set(sql.match(/dockflow_\w+/g))]).toEqual(['dockflow_private']);
    expect(() =>
      rlsEnforcementSql({ migrator: 'x; drop table "user"', app: 'a', panel: 'p' }),
    ).toThrow('Invalid Postgres role name');
  });

  test('checked-in migration carries the canonical enforcement SQL', () => {
    // Applied migrations are never edited, so canonical SQL changes ship
    // as a new forward migration: some checked-in migration must carry
    // the current canonical body exactly, or migrate-path databases
    // never receive the update.
    const migrationsDir = path.join(import.meta.dir, '../../../packages/server/src/db/migrations');
    const canonical = rlsEnforcementSql(DEFAULT_RLS_ROLE_NAMES).trim();
    const carriers = readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort()
      .map((name) => readFileSync(path.join(migrationsDir, name), 'utf8'))
      .filter((sql) => sql.replaceAll('--> statement-breakpoint', '').includes(canonical));
    expect(carriers.length).toBeGreaterThan(0);
    const migration = carriers.at(-1) ?? '';
    expect(migration).toContain('workspaces_owner_transfer');
    expect(migration).toContain('force row level security');
    expect(migration).toContain('grant "dockflow_panel" to "dockflow_app"');
    // Exact canonical body (dollar-quoting intact), breakpoint markers aside.
    expect(migration.replaceAll('--> statement-breakpoint', '')).toContain(
      rlsEnforcementSql(DEFAULT_RLS_ROLE_NAMES).trim(),
    );
  });
});

describe('db:roles helpers', () => {
  test('args default to check and parse apply/rollback/env-file', () => {
    expect(parseDbRolesArgs([])).toEqual({ mode: 'check', writeEnv: false, envFile: '.env' });
    expect(parseDbRolesArgs(['--apply', '--write-env', '--env-file', 'x.env'])).toEqual({
      mode: 'apply',
      writeEnv: true,
      envFile: 'x.env',
    });
    expect(() => parseDbRolesArgs(['--nope'])).toThrow('unknown argument');
  });

  test('conflicting modes and a dead --write-env fail closed', () => {
    expect(() => parseDbRolesArgs(['--apply', '--rollback'])).toThrow('exactly one');
    expect(() => parseDbRolesArgs(['--check', '--write-env'])).toThrow('--write-env only applies');
    expect(() => parseDbRolesArgs(['--write-env'])).toThrow('--write-env only applies');
    expect(() => parseDbRolesArgs(['--env-file', '--apply'])).toThrow('--env-file needs a path');
    expect(() => parseDbRolesArgs(['--env-file', 'a.env', '--env-file', 'b.env'])).toThrow(
      'more than once',
    );
  });

  test('duplicate env keys collapse so a stale line cannot override the flip', () => {
    const text = [
      'DATABASE_RLS_ENFORCEMENT=warn',
      'OTHER=kept',
      'DATABASE_RLS_ENFORCEMENT=off',
      '',
    ].join('\n');
    const updated = updateEnvText(text, { DATABASE_RLS_ENFORCEMENT: 'enforce' });
    expect(updated).toBe('DATABASE_RLS_ENFORCEMENT=enforce\nOTHER=kept\n');
    expect(readEnvValue(updated, 'DATABASE_RLS_ENFORCEMENT')).toBe('enforce');
    // Reads see the effective (last) value from a duplicate-carrying backup.
    expect(readEnvValue(text, 'DATABASE_RLS_ENFORCEMENT')).toBe('off');
    expect(() => updateEnvText(text, { DATABASE_RLS_ENFORCEMENT: 'enforce\nEVIL=1' })).toThrow(
      'single line',
    );
  });

  test('env text updates preserve other lines and round-trip values', () => {
    const text = 'DATABASE_URL=postgres://old\nBETTER_AUTH_SECRET=keep-me\n';
    const updated = updateEnvText(text, {
      DATABASE_URL: 'postgres://dockflow_app:p%40ss@127.0.0.1:5432/dockflow',
      DATABASE_RLS_ENFORCEMENT: 'enforce',
    });
    expect(updated).toContain('BETTER_AUTH_SECRET=keep-me');
    expect(readEnvValue(updated, 'DATABASE_URL')).toBe(
      'postgres://dockflow_app:p%40ss@127.0.0.1:5432/dockflow',
    );
    expect(readEnvValue(updated, 'DATABASE_RLS_ENFORCEMENT')).toBe('enforce');
    expect(readEnvValue(updated, 'MISSING')).toBeNull();
  });

  test('role URLs swap credentials and redaction masks the password', () => {
    const url = buildRoleUrl(
      'postgres://admin:secret@127.0.0.1:55432/dockflow',
      'dockflow_app',
      'p@ss word',
    );
    expect(url).toContain('dockflow_app');
    expect(url).toContain('127.0.0.1:55432');
    expect(redactUrl(url)).toBe('postgres://dockflow_app:***@127.0.0.1:55432/dockflow');
    expect(redactUrl(url)).toContain('***');
  });
});

describe('sideDatabaseUrlBlockers', () => {
  const names = { migrator: 'dockflow_migrator', panel: 'dockflow_panel' };

  test('direct/replica URLs as migrator or panel are named blockers', () => {
    const blockers = sideDatabaseUrlBlockers(
      {
        DATABASE_DIRECT_URL: 'postgres://dockflow_migrator:secret@127.0.0.1:5432/dockflow',
        DATABASE_REPLICA_URL: 'postgres://dockflow_panel:secret@127.0.0.1:5432/dockflow',
      },
      names,
    );
    expect(blockers).toEqual([
      'DATABASE_DIRECT_URL connects as dockflow_migrator, bypassing workspace RLS; point it at the app role (or an equally contained read role) or unset it',
      'DATABASE_REPLICA_URL connects as dockflow_panel, bypassing workspace RLS; point it at the app role (or an equally contained read role) or unset it',
    ]);
  });

  test('app role, contained read role and unset side URLs pass', () => {
    expect(
      sideDatabaseUrlBlockers(
        {
          DATABASE_DIRECT_URL: 'postgres://dockflow_app:secret@127.0.0.1:5432/dockflow',
          DATABASE_REPLICA_URL: 'postgres://dockflow_reader:secret@127.0.0.1:5432/dockflow',
        },
        names,
      ),
    ).toEqual([]);
    expect(sideDatabaseUrlBlockers({}, names)).toEqual([]);
  });
});
