import { describe, expect, test } from 'bun:test';
import { launchPickerEntries } from '../../../packages/client/src/lib/launch-picker-entries';
import { parseLaunchFile } from '../../../packages/client/src/lib/parse-launch-file';
import { resolveLaunch } from '../../../packages/client/src/lib/resolve-launch';
import { substituteLaunchVariables } from '../../../packages/client/src/lib/substitute-launch-variables';

const launchJson = {
  version: '0.2.0',
  configurations: [
    {
      name: 'Launch app',
      type: 'node',
      request: 'launch',
      program: '$' + '{workspaceFolder}/src/main.ts',
      args: ['--port', '$' + '{input:port}'],
      cwd: '$' + '{workspaceFolder}',
      env: Object.fromEntries([['TOKEN', '$' + '{env:TOKEN}']]),
      preLaunchTask: 'build',
      presentation: { group: 'app', order: 2 },
    },
    {
      name: 'Attach worker',
      type: 'node',
      request: 'attach',
      port: 9229,
      presentation: { group: 'app', order: 1 },
    },
    {
      name: 'Hidden helper',
      type: 'node',
      request: 'launch',
      program: '$' + '{file}',
      presentation: { hidden: true },
    },
  ],
  compounds: [
    {
      name: 'App + worker',
      configurations: ['Launch app', 'Attach worker'],
      stopAll: true,
      preLaunchTask: 'prepare',
    },
  ],
  inputs: [{ id: 'port', type: 'promptString', description: 'Port' }],
};

describe('debug launch (PLAN 80)', () => {
  test('parses configurations, compounds and inputs without issues', () => {
    const { file, issues } = parseLaunchFile(launchJson);
    expect(issues).toEqual([]);
    expect(file.configurations.map((config) => config.name)).toEqual([
      'Launch app',
      'Attach worker',
      'Hidden helper',
    ]);
    expect(file.compounds[0]?.configurations).toEqual(['Launch app', 'Attach worker']);
    expect(file.inputs).toEqual([{ id: 'port', type: 'promptString', description: 'Port' }]);
  });

  test('named issues: duplicate, invalid request, attach target, compound refs', () => {
    const { issues } = parseLaunchFile({
      configurations: [
        { name: 'A', type: 'node', request: 'launch' },
        { name: 'A', type: 'node', request: 'launch' },
        { name: 'B', request: 'launch' },
        { name: 'C', type: 'node', request: 'sideways' },
        { name: 'D', type: 'node', request: 'attach' },
        { type: 'node', request: 'launch' },
      ],
      compounds: [
        { name: 'E', configurations: ['A', 'nope'] },
        { name: 'F', configurations: [] },
      ],
    });
    expect(issues.map((issue) => issue.code)).toEqual([
      'missing-version',
      'duplicate-name',
      'missing-type',
      'invalid-request',
      'attach-without-target',
      'missing-name',
      'compound-unknown-configuration',
      'compound-empty',
    ]);
    expect(parseLaunchFile('nope').issues[0]?.code).toBe('not-an-object');
  });

  test('variable substitution incl. env/config/input; unresolved named', () => {
    expect(
      substituteLaunchVariables('$' + '{workspaceFolder}/' + '$' + '{fileBasename}', {
        workspaceFolder: '/repo',
        fileBasename: 'main.ts',
      }),
    ).toEqual({ value: '/repo/main.ts', unresolved: [] });
    expect(
      substituteLaunchVariables('$' + '{env:HOME} ' + '$' + '{input:port} ' + '$' + '{bogus}', {
        env: Object.fromEntries([['HOME', '/h']]),
      }),
    ).toEqual({
      value: '/h ' + '$' + '{input:port} ' + '$' + '{bogus}',
      unresolved: ['input:port', 'bogus'],
    });
  });

  test('compound resolution substitutes, orders tasks, stopAll', () => {
    const { file } = parseLaunchFile(launchJson);
    const resolved = resolveLaunch(file, 'App + worker', {
      workspaceFolder: '/repo',
      input: { port: '3000' },
      env: Object.fromEntries([['TOKEN', 'secret']]),
    });
    expect(resolved.issues).toEqual([]);
    expect(resolved.kind).toBe('compound');
    expect(resolved.stopAll).toBe(true);
    expect(resolved.preLaunchTasks).toEqual(['prepare', 'build']);
    expect(resolved.configurations[0]?.program).toBe('/repo/src/main.ts');
    expect(resolved.configurations[0]?.args).toEqual(['--port', '3000']);
    expect(resolved.configurations[0]?.env).toEqual(Object.fromEntries([['TOKEN', 'secret']]));
    expect(resolved.configurations[1]?.port).toBe(9229);
  });

  test('unresolved variables and unknown names refuse to start anything', () => {
    const { file } = parseLaunchFile(launchJson);
    const unresolved = resolveLaunch(file, 'Launch app', { workspaceFolder: '/repo' });
    expect(unresolved.configurations).toEqual([]);
    expect(unresolved.issues.map((issue) => issue.code)).toEqual([
      'unresolved-variable',
      'unresolved-variable',
    ]);
    const unknown = resolveLaunch(file, 'nope');
    expect(unknown.configurations).toEqual([]);
    expect(unknown.issues[0]?.code).toBe('compound-unknown-configuration');
  });

  test('picker order honours presentation group/order and hides hidden', () => {
    const { file } = parseLaunchFile(launchJson);
    expect(launchPickerEntries(file)).toEqual([
      { name: 'App + worker', kind: 'compound' },
      { name: 'Attach worker', kind: 'configuration' },
      { name: 'Launch app', kind: 'configuration' },
    ]);
  });
});
