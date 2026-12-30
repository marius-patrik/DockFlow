import { describe, expect, test } from 'bun:test';
import {
  type DebugAdapterDescriptor,
  debugAdapterTypesForLanguage,
  effectiveAdapter,
  resolveDebugAdapter,
  validateDebugAdapters,
  visibleDebugAdapters,
} from '../../../packages/client/src/lib/debug-adapter';

const node: DebugAdapterDescriptor = {
  type: 'node',
  label: 'Node.js',
  languages: ['javascript', 'typescript'],
  program: '${extensionFolder}/debugAdapter.js',
  runtime: 'node',
  runtimeArgs: ['--nolazy'],
  env: { NODE_ENV: 'development', DROP_ME: null },
  windows: { runtime: 'node.exe', env: { NODE_ENV: 'production' } },
};

const remote: DebugAdapterDescriptor = { type: 'remote', label: 'Remote', port: 4711 };

describe('debug adapter registry (PLAN 45)', () => {
  test('valid executable, server and pipe descriptors pass', () => {
    expect(
      validateDebugAdapters([node, remote, { type: 'pipe', pipeName: '/tmp/dap.sock' }]),
    ).toEqual([]);
  });

  test('named issues: type, duplicate, transport, runtime, port, pipe, env', () => {
    const codes = validateDebugAdapters([
      { type: '' },
      { type: 'a' },
      { type: 'a', program: 'x', port: 1 },
      { type: 'b', runtime: 'node' },
      { type: 'c', port: 70000 },
      { type: 'd', pipeName: '  ' },
      { type: 'e', program: 'x', env: { 'not-a-key': '1' } },
      { type: 'f', program: 'x', windows: { runtime: 'node.exe', program: undefined, port: 0 } },
    ]).map((i) => i.code);
    expect(codes).toContain('missing-type');
    expect(codes).toContain('duplicate-type');
    expect(codes).toContain('no-transport');
    expect(codes).toContain('conflicting-transports');
    expect(codes).toContain('runtime-without-program');
    expect(codes).toContain('invalid-port');
    expect(codes).toContain('empty-pipe-name');
    expect(codes).toContain('invalid-env-key');
  });

  test('executable plan: runtime wraps program, env null deletes, variables substitute', () => {
    const result = resolveDebugAdapter([node], 'node', 'linux', {
      extensionFolder: '/ext/node-debug',
    });
    expect(result).toEqual({
      ok: true,
      plan: {
        kind: 'executable',
        type: 'node',
        command: 'node',
        args: ['--nolazy', '/ext/node-debug/debugAdapter.js'],
        env: { NODE_ENV: 'development' },
      },
    });
  });

  test('platform override layers field by field and merges env', () => {
    const effective = effectiveAdapter(node, 'windows');
    expect(effective.runtime).toBe('node.exe');
    expect(effective.program).toBe(node.program);
    expect(effective.env).toEqual({ NODE_ENV: 'production', DROP_ME: null });
    const result = resolveDebugAdapter([node], 'node', 'windows', { extensionFolder: 'C:/ext' });
    expect(result.ok && result.plan.kind === 'executable' && result.plan.command).toBe('node.exe');
    expect(result.ok && result.plan.kind === 'executable' && result.plan.env).toEqual({
      NODE_ENV: 'production',
    });
  });

  test('no-runtime executable runs the program directly with its args and cwd', () => {
    const result = resolveDebugAdapter(
      [
        {
          type: 'lldb',
          program: '/usr/bin/lldb-dap',
          args: ['--port=0'],
          cwd: '${workspaceFolder}',
        },
      ],
      'lldb',
      'osx',
      { workspaceFolder: '/work/app' },
    );
    expect(result).toEqual({
      ok: true,
      plan: {
        kind: 'executable',
        type: 'lldb',
        command: '/usr/bin/lldb-dap',
        args: ['--port=0'],
        cwd: '/work/app',
        env: {},
      },
    });
  });

  test('server plan defaults host to loopback, pipe plan passes the name', () => {
    expect(resolveDebugAdapter([remote], 'remote', 'linux')).toEqual({
      ok: true,
      plan: { kind: 'server', type: 'remote', host: '127.0.0.1', port: 4711 },
    });
    expect(
      resolveDebugAdapter([{ type: 'p', pipeName: '\\\\.\\pipe\\dap' }], 'p', 'windows'),
    ).toEqual({ ok: true, plan: { kind: 'pipe', type: 'p', pipeName: '\\\\.\\pipe\\dap' } });
  });

  test('unknown type and unresolved variable refuse by name', () => {
    const unknown = resolveDebugAdapter([node], 'python', 'linux');
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues[0]?.code).toBe('unknown-type');

    const unresolved = resolveDebugAdapter([node], 'node', 'linux');
    expect(unresolved.ok).toBe(false);
    if (!unresolved.ok) {
      expect(unresolved.issues.map((i) => i.code)).toEqual(['unresolved-variable']);
      expect(unresolved.issues[0]?.message).toContain('${extensionFolder}');
    }
  });

  test('invalid descriptor refuses resolution instead of launching', () => {
    const result = resolveDebugAdapter([{ type: 'bad', program: 'x', port: 1 }], 'bad', 'linux');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.code)).toContain('conflicting-transports');
  });

  test('pickers: hidden excluded, label order, language filter', () => {
    const all: DebugAdapterDescriptor[] = [
      { type: 'z', label: 'Zebra', program: 'z', languages: ['typescript'] },
      { type: 'a', label: 'Alpha', program: 'a', languages: ['typescript', 'rust'] },
      { type: 'h', label: 'Hidden', program: 'h', hidden: true, languages: ['typescript'] },
    ];
    expect(visibleDebugAdapters(all).map((d) => d.type)).toEqual(['a', 'z']);
    expect(debugAdapterTypesForLanguage(all, 'typescript')).toEqual(['z', 'a']);
    expect(debugAdapterTypesForLanguage(all, 'rust')).toEqual(['a']);
    expect(debugAdapterTypesForLanguage(all, 'go')).toEqual([]);
  });
});
