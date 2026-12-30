// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import {
  adapterTypesForLanguage,
  configurationSnippetsForType,
  debuggerPickerEntries,
  initialLaunchConfigurations,
  parseDebuggerContributions,
  resolveDebugAdapter,
} from '../../../packages/client/src/lib/debug-adapter-registry';

const raw = [
  {
    type: 'node',
    label: 'Node.js',
    languages: ['javascript', 'typescript'],
    program: '$' + '{extensionPath}/out/nodeDebug.js',
    runtime: 'node',
    runtimeArgs: ['--nolazy'],
    args: ['--server=4711'],
    env: { NODE_ENV: 'debug', TRACE: '$' + '{traceLevel}' },
    cwd: '$' + '{workspaceFolder}',
    variables: { traceLevel: 'off' },
    win: { program: '$' + '{extensionPath}/out/nodeDebugWin.js', env: { TRACE: 'win' } },
    initialConfigurations: [
      { name: 'Launch Program', program: '$' + '{workspaceFolder}/index.js' },
      { type: 'node', request: 'attach', name: 'Attach', port: 9229 },
    ],
    configurationSnippets: [
      {
        label: 'Node: Launch',
        description: 'Launch a Node program',
        body: { type: 'node', request: 'launch', name: 'Launch', program: '$' + '{file}' },
      },
    ],
  },
  {
    type: 'python',
    label: 'Python Debugger',
    languages: ['python'],
    program: '/opt/debugpy/adapter',
  },
  { type: 'chrome', label: 'Chrome', languages: ['javascript'], program: 'chrome-adapter' },
];

const vars = { extensionPath: '/ext/node', workspaceFolder: '/work/app' };

describe('debug adapter registry (PLAN 48)', () => {
  test('parses contributions, keeping order, languages, snippets and initials', () => {
    const { contributions, issues } = parseDebuggerContributions({ debuggers: raw });
    expect(issues).toEqual([]);
    expect(contributions.map((entry) => entry.type)).toEqual(['node', 'python', 'chrome']);
    expect(contributions[0]?.languages).toEqual(['javascript', 'typescript']);
    expect(contributions[0]?.configurationSnippets?.[0]?.label).toBe('Node: Launch');
    expect(contributions[0]?.initialConfigurations).toHaveLength(2);
  });

  test('resolves a runtime adapter: command, arg order, env, cwd, variables', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const { adapter, issues } = resolveDebugAdapter(contributions, 'node', 'linux', vars);
    expect(issues).toEqual([]);
    expect(adapter).toEqual({
      type: 'node',
      label: 'Node.js',
      command: 'node',
      args: ['--nolazy', '/ext/node/out/nodeDebug.js', '--server=4711'],
      env: { NODE_ENV: 'debug', TRACE: 'off' },
      cwd: '/work/app',
      languages: ['javascript', 'typescript'],
      via: 'runtime',
    });
  });

  test('caller variables override contribution variable defaults', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const { adapter } = resolveDebugAdapter(contributions, 'node', 'darwin', {
      ...vars,
      traceLevel: 'verbose',
    });
    expect(adapter?.env.TRACE).toBe('verbose');
  });

  test('platform block merges field by field and env key by key', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const { adapter, issues } = resolveDebugAdapter(contributions, 'node', 'win32', vars);
    expect(issues).toEqual([]);
    expect(adapter?.command).toBe('node');
    expect(adapter?.args).toEqual(['--nolazy', '/ext/node/out/nodeDebugWin.js', '--server=4711']);
    expect(adapter?.env).toEqual({ NODE_ENV: 'debug', TRACE: 'win' });
    expect(adapter?.cwd).toBe('/work/app');
  });

  test('program-only adapter spawns the program directly', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const { adapter } = resolveDebugAdapter(contributions, 'python', 'linux');
    expect(adapter?.command).toBe('/opt/debugpy/adapter');
    expect(adapter?.args).toEqual([]);
    expect(adapter?.via).toBe('program');
    expect(adapter?.cwd).toBeUndefined();
  });

  test('runtime without a program still resolves (runtime is the adapter)', () => {
    const { contributions } = parseDebuggerContributions([
      { type: 'lldb', label: 'LLDB', runtime: 'lldb-dap', runtimeArgs: ['--port', '0'] },
    ]);
    const { adapter, issues } = resolveDebugAdapter(contributions, 'lldb', 'darwin');
    expect(issues).toEqual([]);
    expect(adapter?.command).toBe('lldb-dap');
    expect(adapter?.args).toEqual(['--port', '0']);
  });

  test('named refusals: unknown type, no program, unresolved variable', () => {
    const { contributions } = parseDebuggerContributions([
      ...raw,
      { type: 'empty', label: 'Empty' },
    ]);
    expect(resolveDebugAdapter(contributions, 'ruby', 'linux').issues[0]?.code).toBe(
      'unknown-type',
    );
    const empty = resolveDebugAdapter(contributions, 'empty', 'linux');
    expect(empty.adapter).toBeUndefined();
    expect(empty.issues[0]?.code).toBe('no-adapter-program');
    const unresolved = resolveDebugAdapter(contributions, 'node', 'linux', {});
    expect(unresolved.adapter).toBeUndefined();
    expect(unresolved.issues.map((issue) => issue.code)).toContain('unresolved-variable');
    expect(unresolved.issues[0]?.message).toContain('$' + '{extensionPath}');
  });

  test('parse drops invalid entries with named issues, keeps the valid ones', () => {
    const { contributions, issues } = parseDebuggerContributions([
      { label: 'No type' },
      { type: 'nolabel' },
      { type: 'node', label: 'Node.js', program: 'a' },
      { type: 'node', label: 'Node again', program: 'b' },
      { type: 'bad', label: 'Bad', args: [42], languages: 'python' },
      'junk',
    ]);
    expect(contributions.map((entry) => entry.type)).toEqual(['node', 'bad']);
    expect(issues.map((issue) => issue.code)).toEqual([
      'missing-type',
      'missing-label',
      'duplicate-type',
      'invalid-field',
      'invalid-field',
      'not-an-object',
    ]);
    expect(parseDebuggerContributions(42).issues[0]?.code).toBe('not-a-list');
  });

  test('language lookup and picker put matching debuggers first, label order', () => {
    const { contributions } = parseDebuggerContributions(raw);
    expect(adapterTypesForLanguage(contributions, 'javascript')).toEqual(['chrome', 'node']);
    expect(adapterTypesForLanguage(contributions, 'rust')).toEqual([]);
    const picker = debuggerPickerEntries(contributions, 'python');
    expect(picker.map((entry) => entry.type)).toEqual(['python', 'chrome', 'node']);
    expect(picker[0]?.matchesLanguage).toBe(true);
    expect(picker[1]?.matchesLanguage).toBe(false);
    expect(debuggerPickerEntries(contributions).map((entry) => entry.label)).toEqual([
      'Chrome',
      'Node.js',
      'Python Debugger',
    ]);
  });

  test('initial configurations fill type/request and are deep copies', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const node = contributions[0];
    if (node === undefined) throw new Error('node contribution missing');
    const initials = initialLaunchConfigurations(node);
    expect(initials[0]).toEqual({
      type: 'node',
      request: 'launch',
      name: 'Launch Program',
      program: '$' + '{workspaceFolder}/index.js',
    });
    expect(initials[1]?.request).toBe('attach');
    const first = initials[0];
    if (first) first.name = 'Mutated';
    expect(initialLaunchConfigurations(node)[0]?.name).toBe('Launch Program');
  });

  test('synthesizes an initial configuration when none are declared', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const python = contributions[1];
    if (python === undefined) throw new Error('python contribution missing');
    expect(initialLaunchConfigurations(python, 'attach')).toEqual([
      { type: 'python', request: 'attach', name: 'Python Debugger' },
    ]);
  });

  test('snippets come back per type as copies; unknown type is empty', () => {
    const { contributions } = parseDebuggerContributions(raw);
    const snippets = configurationSnippetsForType(contributions, 'node');
    expect(snippets).toHaveLength(1);
    expect(snippets[0]?.body.program).toBe('$' + '{file}');
    const snippet = snippets[0];
    if (snippet) snippet.body.program = 'mutated';
    expect(configurationSnippetsForType(contributions, 'node')[0]?.body.program).toBe(
      '$' + '{file}',
    );
    expect(configurationSnippetsForType(contributions, 'ruby')).toEqual([]);
  });
});
