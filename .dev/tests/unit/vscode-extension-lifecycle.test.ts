import { describe, expect, test } from 'bun:test';
import {
  applyExtensionAction,
  extensionEnablementCounts,
  normaliseExtensionId,
  planExtensionInstall,
  planExtensionUninstall,
  resolveExtensionEnablement,
} from '@/lib/vscode-extension-lifecycle';

const INSTALLED = [
  { id: 'MS-Python.Python', version: '2026.1.0' },
  { id: 'esbenp.prettier-vscode', version: '11.0.0', enabled: false },
  { id: 'vscode.git', version: '1.0.0', builtin: true },
  { id: 'dbaeumer.vscode-eslint', version: '3.0.0', enabled: true },
];

describe('vscode extension lifecycle ids', () => {
  test('normalises case and rejects malformed ids', () => {
    expect(normaliseExtensionId(' MS-Python.Python ')).toBe('ms-python.python');
    expect(normaliseExtensionId('publisher')).toBeUndefined();
    expect(normaliseExtensionId('a.b.c')).toBeUndefined();
    expect(normaliseExtensionId('-bad.name')).toBeUndefined();
    expect(normaliseExtensionId(42)).toBeUndefined();
  });
});

describe('vscode extension enablement resolution', () => {
  test('workspace override wins over global, global wins over default', () => {
    const { extensions, issues } = resolveExtensionEnablement(INSTALLED, {
      'esbenp.prettier-vscode': true,
      'dbaeumer.vscode-eslint': false,
    });
    expect(issues).toEqual([]);
    const byId = new Map(extensions.map((entry) => [entry.id, entry]));
    expect(byId.get('ms-python.python')).toMatchObject({
      enabled: true,
      scope: 'default',
      label: 'Enabled',
      canUninstall: true,
    });
    expect(byId.get('esbenp.prettier-vscode')).toMatchObject({
      enabled: true,
      scope: 'workspace',
      label: 'Enabled (Workspace)',
    });
    expect(byId.get('dbaeumer.vscode-eslint')).toMatchObject({
      enabled: false,
      scope: 'workspace',
      label: 'Disabled (Workspace)',
    });
    expect(byId.get('vscode.git')).toMatchObject({
      enabled: true,
      builtin: true,
      canUninstall: false,
    });
    expect(extensions.map((entry) => entry.id)).toEqual([
      'dbaeumer.vscode-eslint',
      'esbenp.prettier-vscode',
      'ms-python.python',
      'vscode.git',
    ]);
    expect(extensionEnablementCounts(extensions)).toEqual({
      installed: 4,
      enabled: 3,
      disabled: 1,
      workspaceOverrides: 2,
      builtin: 1,
    });
  });

  test('global disable labels Disabled; bad entries are named issues', () => {
    const { extensions, issues } = resolveExtensionEnablement(
      [...INSTALLED, { id: 'not an id' }, { id: 'ms-python.python' }],
      { 'ghost.missing': true, 'also bad': false },
    );
    expect(extensions.find((entry) => entry.id === 'esbenp.prettier-vscode')?.label).toBe(
      'Disabled',
    );
    expect(issues.map((issue) => issue.code)).toEqual([
      'invalid-id',
      'duplicate-id',
      'override-not-installed',
      'invalid-id',
    ]);
  });
});

describe('vscode extension lifecycle actions', () => {
  const state = {
    installed: INSTALLED,
    workspaceOverrides: { 'dbaeumer.vscode-eslint': false },
  };

  test('install adds, repeat install refuses by name', () => {
    const installed = applyExtensionAction(state, {
      kind: 'install',
      id: 'Rust-Lang.Rust-Analyzer',
      version: '0.4.0',
    });
    expect(installed.applied).toBe(true);
    expect(installed.state.installed.map((entry) => entry.id)).toContain('rust-lang.rust-analyzer');
    const repeat = applyExtensionAction(installed.state, {
      kind: 'install',
      id: 'rust-lang.rust-analyzer',
    });
    expect(repeat.applied).toBe(false);
    expect(repeat.issues.map((issue) => issue.code)).toEqual(['already-installed']);
  });

  test('disable/enable globally and per workspace, clear override', () => {
    const disabled = applyExtensionAction(state, { kind: 'disable', id: 'ms-python.python' });
    expect(disabled.applied).toBe(true);
    expect(
      resolveExtensionEnablement(
        disabled.state.installed,
        disabled.state.workspaceOverrides,
      ).extensions.find((entry) => entry.id === 'ms-python.python')?.label,
    ).toBe('Disabled');

    const workspaceEnabled = applyExtensionAction(disabled.state, {
      kind: 'enable-workspace',
      id: 'ms-python.python',
    });
    expect(
      resolveExtensionEnablement(
        workspaceEnabled.state.installed,
        workspaceEnabled.state.workspaceOverrides,
      ).extensions.find((entry) => entry.id === 'ms-python.python')?.label,
    ).toBe('Enabled (Workspace)');

    const cleared = applyExtensionAction(workspaceEnabled.state, {
      kind: 'clear-workspace-override',
      id: 'ms-python.python',
    });
    expect(cleared.applied).toBe(true);
    expect(cleared.state.workspaceOverrides).toEqual({ 'dbaeumer.vscode-eslint': false });

    const repeat = applyExtensionAction(cleared.state, {
      kind: 'disable',
      id: 'ms-python.python',
    });
    expect(repeat.applied).toBe(false);
    expect(repeat.issues.map((issue) => issue.code)).toEqual(['already-in-state']);
  });

  test('uninstall drops the override; built-in and missing refuse', () => {
    const removed = applyExtensionAction(state, {
      kind: 'uninstall',
      id: 'dbaeumer.vscode-eslint',
    });
    expect(removed.applied).toBe(true);
    expect(removed.state.installed.map((entry) => entry.id)).toEqual([
      'ms-python.python',
      'esbenp.prettier-vscode',
      'vscode.git',
    ]);
    expect(removed.state.workspaceOverrides).toEqual({});

    const builtin = applyExtensionAction(state, { kind: 'uninstall', id: 'vscode.git' });
    expect(builtin.applied).toBe(false);
    expect(builtin.issues.map((issue) => issue.code)).toEqual(['builtin-uninstall']);
    expect(builtin.state.installed).toHaveLength(4);

    const missing = applyExtensionAction(state, { kind: 'enable', id: 'ghost.missing' });
    expect(missing.applied).toBe(false);
    expect(missing.issues.map((issue) => issue.code)).toEqual(['not-installed']);
  });
});

describe('vscode extension install/uninstall plans', () => {
  const catalogue = [
    { id: 'acme.pack', extensionPack: ['acme.one', 'acme.two'] },
    { id: 'acme.one', extensionDependencies: ['acme.base'] },
    { id: 'acme.two', extensionDependencies: ['acme.base'] },
    { id: 'acme.base' },
    { id: 'acme.loop-a', extensionDependencies: ['acme.loop-b'] },
    { id: 'acme.loop-b', extensionDependencies: ['acme.loop-a'] },
  ];

  test('pack and dependencies expand transitively, dependencies first', () => {
    const plan = planExtensionInstall(['acme.pack'], catalogue, [{ id: 'acme.two' }]);
    expect(plan.toInstall).toEqual(['acme.base', 'acme.one', 'acme.pack']);
    expect(plan.alreadyInstalled).toEqual(['acme.two']);
    expect(plan.issues).toEqual([]);
  });

  test('missing catalogue entries and cycles are named, plan stays usable', () => {
    const missing = planExtensionInstall(['acme.ghost'], catalogue);
    expect(missing.toInstall).toEqual([]);
    expect(missing.issues.map((issue) => issue.code)).toEqual(['dependency-missing']);

    const cycle = planExtensionInstall(['acme.loop-a'], catalogue);
    expect(cycle.issues.map((issue) => issue.code)).toEqual(['dependency-cycle']);
    expect(cycle.toInstall).toContain('acme.loop-a');
  });

  test('uninstall plan names dependents; pack membership does not block', () => {
    const installed = [
      { id: 'acme.base' },
      { id: 'acme.one', extensionDependencies: ['acme.base'] },
      { id: 'acme.pack', extensionPack: ['acme.base'] },
      { id: 'vscode.git', builtin: true },
    ];
    const plan = planExtensionUninstall('acme.base', installed);
    expect(plan.canUninstall).toBe(true);
    expect(plan.dependents).toEqual(['acme.one']);
    expect(plan.issues.map((issue) => issue.code)).toEqual(['dependents-installed']);

    expect(planExtensionUninstall('vscode.git', installed).canUninstall).toBe(false);
    expect(planExtensionUninstall('ghost.missing', installed).issues[0]?.code).toBe(
      'not-installed',
    );
  });
});
