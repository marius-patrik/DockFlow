import { describe, expect, test } from 'bun:test';
import {
  buildExtensionHostModel,
  findContributionConflicts,
  normaliseHostExtensionId,
  parseActivationEvent,
  planExtensionActivation,
  satisfiesEngineRange,
  workspaceContainsMatch,
} from '@/lib/vscode-extension-host';

describe('extension host engine ranges', () => {
  test('caret, tilde, partial, wildcard and comparator ranges', () => {
    expect(satisfiesEngineRange('1.95.0', '^1.80.0')).toBe(true);
    expect(satisfiesEngineRange('2.0.0', '^1.80.0')).toBe(false);
    expect(satisfiesEngineRange('1.79.9', '^1.80.0')).toBe(false);
    expect(satisfiesEngineRange('1.80.5', '~1.80.0')).toBe(true);
    expect(satisfiesEngineRange('1.81.0', '~1.80.0')).toBe(false);
    expect(satisfiesEngineRange('1.95.0', '*')).toBe(true);
    expect(satisfiesEngineRange('1.95.0', '1.x')).toBe(true);
    expect(satisfiesEngineRange('1.80.9', '1.80.x')).toBe(true);
    expect(satisfiesEngineRange('1.81.0', '1.80')).toBe(false);
    expect(satisfiesEngineRange('1.95.0', '>=1.80.0 <2.0.0')).toBe(true);
    expect(satisfiesEngineRange('1.95.0', '^1.70.0 || ^1.90.0')).toBe(true);
    expect(satisfiesEngineRange('1.85.0', '1.80.0 - 1.90.0')).toBe(true);
    expect(satisfiesEngineRange('1.91.0', '1.80.0 - 1.90.0')).toBe(false);
    expect(satisfiesEngineRange('0.2.5', '^0.2.0')).toBe(true);
    expect(satisfiesEngineRange('0.3.0', '^0.2.0')).toBe(false);
  });

  test('malformed host or unsupported range is undefined, never guessed', () => {
    expect(satisfiesEngineRange('banana', '^1.80.0')).toBeUndefined();
    expect(satisfiesEngineRange('1.95.0', 'latest')).toBeUndefined();
    expect(satisfiesEngineRange('1.95.0', '')).toBeUndefined();
    expect(satisfiesEngineRange('1.95.0', '^1.80.0 ||')).toBeUndefined();
  });
});

describe('activation event parsing', () => {
  test('bare, prefixed and workspace events', () => {
    expect(parseActivationEvent('*')).toEqual({ kind: 'startup', implicit: false });
    expect(parseActivationEvent('onStartupFinished')?.kind).toBe('startup-finished');
    expect(parseActivationEvent('onLanguage:python')).toEqual({
      kind: 'language',
      value: 'python',
      implicit: false,
    });
    expect(parseActivationEvent('workspaceContains:**/Cargo.toml')).toEqual({
      kind: 'workspace-contains',
      value: '**/Cargo.toml',
      implicit: false,
    });
    expect(parseActivationEvent('onUri')?.kind).toBe('uri');
  });

  test('unknown or empty-argument events refuse by name', () => {
    expect(parseActivationEvent('onBanana:x')).toBeUndefined();
    expect(parseActivationEvent('onLanguage:')).toBeUndefined();
    expect(parseActivationEvent(42)).toBeUndefined();
    const model = buildExtensionHostModel({
      id: 'acme.tool',
      enginesVscode: '^1.80.0',
      activationEvents: ['onBanana:x', 'onLanguage:python', 'onLanguage:python'],
      main: './out/main.js',
    });
    expect(model.activationEvents).toHaveLength(1);
    expect(model.issues.map((issue) => issue.code)).toEqual([
      'unknown-activation-event',
      'duplicate-activation-event',
    ]);
  });
});

describe('host model validation', () => {
  test('normalises id, inventories contributions, implicit events', () => {
    const model = buildExtensionHostModel({
      id: 'MS-Python.Python',
      version: '2026.2.0',
      enginesVscode: '^1.80.0',
      contributes: {
        commands: ['python.run', 'python.debug'],
        languages: ['python'],
        configuration: ['python.enabled'],
      },
    });
    expect(model.issues).toEqual([]);
    expect(model.id).toBe('ms-python.python');
    expect(normaliseHostExtensionId('bad id')).toBeUndefined();
    expect(model.activationEvents).toContainEqual({
      kind: 'command',
      value: 'python.run',
      implicit: true,
    });
    expect(model.activationEvents).toContainEqual({
      kind: 'language',
      value: 'python',
      implicit: true,
    });
    // configuration contributes no implicit activation event.
    expect(model.activationEvents.some((event) => event.value === 'python.enabled')).toBe(false);
  });

  test('unknown points, duplicates, bad kind and missing entry are named', () => {
    const model = buildExtensionHostModel({
      id: 'acme.tool',
      version: 'not-semver',
      contributes: { commands: ['acme.run', 'acme.run'], banana: ['x'] },
      activationEvents: ['onCommand:acme.run'],
      extensionKind: ['ui', 'banana'],
    });
    const codes = model.issues.map((issue) => issue.code);
    expect(codes).toContain('invalid-version');
    expect(codes).toContain('missing-engine-range');
    expect(codes).toContain('unknown-contribution-point');
    expect(codes).toContain('duplicate-contribution');
    expect(codes).toContain('invalid-extension-kind');
    expect(codes).toContain('missing-entry-point');
    expect(model.extensionKind).toEqual(['ui']);
  });

  test('declarative manifest without entry point is legitimate', () => {
    const model = buildExtensionHostModel({
      id: 'acme.theme-pack',
      enginesVscode: '^1.80.0',
      contributes: { themes: ['acme-dark'] },
    });
    expect(model.issues).toEqual([]);
    expect(model.activationEvents).toEqual([]);
  });
});

describe('workspaceContains glob', () => {
  test('** crosses directories, * and ? stay in one segment', () => {
    expect(workspaceContainsMatch('**/Cargo.toml', 'crates/a/Cargo.toml')).toBe(true);
    expect(workspaceContainsMatch('**/Cargo.toml', 'Cargo.toml')).toBe(true);
    expect(workspaceContainsMatch('*.toml', 'a/Cargo.toml')).toBe(false);
    expect(workspaceContainsMatch('src/*.ts', 'src/main.ts')).toBe(true);
    expect(workspaceContainsMatch('src/?.ts', 'src/ab.ts')).toBe(false);
    expect(workspaceContainsMatch('.vscode/*.json', './.vscode/tasks.json')).toBe(true);
  });
});

describe('activation plan', () => {
  const manifests = [
    {
      id: 'acme.eager',
      enginesVscode: '^1.80.0',
      activationEvents: ['*'],
      main: './main.js',
    },
    {
      id: 'acme.python-tools',
      enginesVscode: '^1.80.0',
      contributes: { languages: ['python'], commands: ['acme.run'] },
    },
    {
      id: 'acme.future',
      enginesVscode: '^2.0.0',
      activationEvents: ['*'],
      main: './main.js',
    },
    { id: 'acme.no-range', activationEvents: ['*'], main: './main.js' },
    {
      id: 'acme.rust-tools',
      enginesVscode: '^1.80.0',
      activationEvents: ['workspaceContains:**/Cargo.toml'],
      main: './main.js',
    },
  ];

  test('language trigger activates implicit, defers rest, refuses incompatible', () => {
    const { decisions } = planExtensionActivation(manifests, '1.95.0', {
      kind: 'language',
      value: 'Python',
    });
    const byId = new Map(decisions.map((decision) => [decision.id, decision]));
    expect(byId.get('acme.python-tools')?.decision).toBe('activate');
    expect(byId.get('acme.python-tools')?.event?.implicit).toBe(true);
    expect(byId.get('acme.eager')?.decision).toBe('defer');
    expect(byId.get('acme.future')?.decision).toBe('refuse');
    expect(byId.get('acme.future')?.issues.map((issue) => issue.code)).toContain(
      'engine-incompatible',
    );
    expect(byId.get('acme.no-range')?.decision).toBe('refuse');
  });

  test('startup sorts eager first; workspaceContains matches files', () => {
    const startup = planExtensionActivation(manifests, '1.95.0', { kind: 'startup' });
    expect(startup.decisions[0]?.id).toBe('acme.eager');
    expect(startup.decisions[0]?.decision).toBe('activate');

    const workspace = planExtensionActivation(manifests, '1.95.0', {
      kind: 'workspace-contains',
      workspaceFiles: ['crates/a/Cargo.toml'],
    });
    const rust = workspace.decisions.find((decision) => decision.id === 'acme.rust-tools');
    expect(rust?.decision).toBe('activate');
  });
});

describe('contribution conflicts', () => {
  test('exclusive points conflict, merging points do not', () => {
    const conflicts = findContributionConflicts([
      {
        id: 'acme.one',
        enginesVscode: '^1.80.0',
        contributes: { commands: ['shared.run'], configuration: ['shared.enabled'] },
      },
      {
        id: 'beta.two',
        enginesVscode: '^1.80.0',
        contributes: { commands: ['shared.run'], configuration: ['shared.enabled'] },
      },
    ]);
    expect(conflicts).toEqual([
      {
        point: 'commands',
        contributedId: 'shared.run',
        extensionIds: ['acme.one', 'beta.two'],
      },
    ]);
  });
});
