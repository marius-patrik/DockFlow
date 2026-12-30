import { describe, expect, test } from 'bun:test';
import {
  detectNpmTasks,
  detectTypescriptTasks,
  expandedCommandLine,
  expandTaskTypes,
  normaliseTaskPath,
} from '../../../packages/client/src/lib/tasks/task-type-expansion';

describe('npm task expansion', () => {
  test('script expands to npm run with VS Code label, detail and build group', () => {
    const result = expandTaskTypes([{ type: 'npm', script: 'build' }], {
      scriptsByPath: { '': { build: 'tsc -b' } },
    });
    expect(result).toEqual({
      ok: true,
      tasks: [
        {
          label: 'npm: build',
          sourceType: 'npm',
          type: 'shell',
          command: 'npm',
          args: ['run', 'build'],
          cwd: undefined,
          detail: 'tsc -b',
          problemMatchers: [],
          isBackground: false,
          group: { kind: 'build' },
          hide: false,
        },
      ],
    });
  });

  test('path becomes cwd and label suffix; extra args go after --', () => {
    const result = expandTaskTypes([
      { type: 'npm', script: 'test', path: './packages/app/', args: ['--watch'] },
    ]);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks[0]?.label).toBe('npm: test - packages/app');
    expect(result.tasks[0]?.cwd).toBe('packages/app');
    expect(result.tasks[0]?.args).toEqual(['run', 'test', '--', '--watch']);
    expect(result.tasks[0]?.group).toEqual({ kind: 'test' });
  });

  test('packageManager yarn forwards args without --, pnpm with --', () => {
    const yarn = expandTaskTypes([{ type: 'npm', script: 'dev', args: ['--port', '1'] }], {
      packageManager: 'yarn',
    });
    const pnpm = expandTaskTypes([{ type: 'npm', script: 'dev', args: ['--port', '1'] }], {
      packageManager: 'pnpm',
    });
    if (!yarn.ok || !pnpm.ok) throw new Error('expected ok');
    const [yarnTask] = yarn.tasks;
    const [pnpmTask] = pnpm.tasks;
    if (!yarnTask || !pnpmTask) throw new Error('expected one task each');
    expect(expandedCommandLine(yarnTask)).toBe('yarn run dev --port 1');
    expect(expandedCommandLine(pnpmTask)).toBe('pnpm run dev -- --port 1');
  });

  test('label/detail/group/matcher/background overrides win over defaults', () => {
    const result = expandTaskTypes([
      {
        type: 'npm',
        script: 'watch',
        label: 'Watch it',
        detail: 'custom',
        group: { kind: 'build', isDefault: true },
        problemMatcher: '$tsc-watch',
        isBackground: false,
        hide: true,
      },
    ]);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks[0]).toMatchObject({
      label: 'Watch it',
      detail: 'custom',
      group: { kind: 'build', isDefault: true },
      problemMatchers: ['$tsc-watch'],
      isBackground: false,
      hide: true,
    });
  });

  test('watch script is background by default', () => {
    const result = expandTaskTypes([{ type: 'npm', script: 'watch' }]);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks[0]?.isBackground).toBe(true);
  });

  test('missing/invalid/unknown script and unknown folder fail closed by name', () => {
    const codes = (definitions: Parameters<typeof expandTaskTypes>[0], context = {}) => {
      const result = expandTaskTypes(definitions, context);
      return result.ok ? [] : result.issues.map((entry) => entry.code);
    };
    expect(codes([{ type: 'npm' }])).toEqual(['missing-script']);
    expect(codes([{ type: 'npm', script: 'build; rm -rf /' }])).toEqual(['invalid-script']);
    expect(
      codes([{ type: 'npm', script: 'nope' }], { scriptsByPath: { '': { build: 'x' } } }),
    ).toEqual(['unknown-script']);
    expect(
      codes([{ type: 'npm', script: 'build', path: 'sub' }], {
        scriptsByPath: { '': { build: 'x' } },
      }),
    ).toEqual(['unknown-package-path']);
    expect(codes([{ type: 'npm', script: 'build', path: '../outside' }])).toEqual(['invalid-path']);
    expect(codes([{ type: 'npm', script: 'build', path: '/abs' }])).toEqual(['invalid-path']);
  });
});

describe('typescript task expansion', () => {
  test('build expands to tsc -p with $tsc matcher and build group', () => {
    const result = expandTaskTypes([{ type: 'typescript', tsconfig: 'tsconfig.json' }]);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks[0]).toMatchObject({
      label: 'tsc: build - tsconfig.json',
      sourceType: 'typescript',
      command: 'tsc',
      args: ['-p', 'tsconfig.json'],
      detail: 'tsc -p tsconfig.json',
      problemMatchers: ['$tsc'],
      isBackground: false,
      group: { kind: 'build' },
    });
  });

  test('watch expands background with $tsc-watch; ./ prefix normalised', () => {
    const result = expandTaskTypes(
      [{ type: 'typescript', tsconfig: './packages/app/tsconfig.json', option: 'watch' }],
      { tsconfigs: ['packages/app/tsconfig.json'] },
    );
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks[0]?.label).toBe('tsc: watch - packages/app/tsconfig.json');
    expect(result.tasks[0]?.args).toEqual(['--watch', '-p', 'packages/app/tsconfig.json']);
    expect(result.tasks[0]?.problemMatchers).toEqual(['$tsc-watch']);
    expect(result.tasks[0]?.isBackground).toBe(true);
  });

  test('explicit matcher replaces the default; extra args append', () => {
    const result = expandTaskTypes([
      {
        type: 'typescript',
        tsconfig: 'tsconfig.json',
        problemMatcher: ['$tsc', '$lessc'],
        args: ['--noEmit'],
      },
    ]);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks[0]?.problemMatchers).toEqual(['$tsc', '$lessc']);
    expect(result.tasks[0]?.args).toEqual(['-p', 'tsconfig.json', '--noEmit']);
  });

  test('missing/invalid/unknown tsconfig and bad option fail closed by name', () => {
    const codes = (definitions: Parameters<typeof expandTaskTypes>[0], context = {}) => {
      const result = expandTaskTypes(definitions, context);
      return result.ok ? [] : result.issues.map((entry) => entry.code);
    };
    expect(codes([{ type: 'typescript' }])).toEqual(['missing-tsconfig']);
    expect(codes([{ type: 'typescript', tsconfig: 'tsconfig' }])).toEqual(['invalid-tsconfig']);
    expect(codes([{ type: 'typescript', tsconfig: '../tsconfig.json' }])).toEqual([
      'invalid-tsconfig',
    ]);
    expect(
      codes([{ type: 'typescript', tsconfig: 'other.json' }], { tsconfigs: ['tsconfig.json'] }),
    ).toEqual(['unknown-tsconfig']);
    expect(codes([{ type: 'typescript', tsconfig: 'tsconfig.json', option: 'serve' }])).toEqual([
      'invalid-option',
    ]);
  });
});

describe('mixed task lists', () => {
  test('shell/process pass through; typeless defaults to shell', () => {
    const result = expandTaskTypes([
      { label: 'echo hi', command: 'echo', args: ['hi there'] },
      { label: 'proc', type: 'process', command: 'node', args: ['x.js'] },
    ]);
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks.map((task) => task.sourceType)).toEqual(['shell', 'process']);
    expect(result.tasks[0]?.detail).toBe("echo 'hi there'");
  });

  test('extension task types are refused by name, never run as shell', () => {
    const result = expandTaskTypes([{ label: 'g', type: 'gulp', command: 'gulp' }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]?.code).toBe('unsupported-task-type');
  });

  test('all issues are collected and no partial list is produced', () => {
    const result = expandTaskTypes([
      { type: 'npm' },
      { type: 'typescript' },
      { label: 'ok', command: 'true' },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((entry) => entry.code)).toEqual([
        'missing-script',
        'missing-tsconfig',
      ]);
    }
  });

  test('duplicate expanded labels fail (dependsOn could not tell them apart)', () => {
    const result = expandTaskTypes([
      { type: 'npm', script: 'build' },
      { label: 'npm: build', command: 'make' },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((entry) => entry.code)).toEqual(['duplicate-label']);
  });

  test('junk args and group are named issues', () => {
    const result = expandTaskTypes([
      {
        label: 'x',
        command: 'true',
        args: [42] as unknown as string[],
        group: 'deploy' as never,
      },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((entry) => entry.code)).toEqual(['invalid-args', 'invalid-group']);
    }
  });
});

describe('auto-detection', () => {
  test('npm detection keeps declaration order, skips junk, marks groups', () => {
    expect(
      detectNpmTasks({ build: 'tsc -b', test: 'bun test', watch: 'tsc -w', empty: ' ', n: 3 }),
    ).toEqual([
      { type: 'npm', script: 'build', detail: 'tsc -b', group: { kind: 'build' } },
      { type: 'npm', script: 'test', detail: 'bun test', group: { kind: 'test' } },
      { type: 'npm', script: 'watch', detail: 'tsc -w', isBackground: true },
    ]);
    expect(detectNpmTasks(null)).toEqual([]);
    expect(detectNpmTasks({ dev: 'vite' }, 'packages/app')[0]?.path).toBe('packages/app');
    expect(detectNpmTasks({ dev: 'vite' }, '../outside')).toEqual([]);
  });

  test('detected npm tasks expand against their own scripts context', () => {
    const scripts = { build: 'tsc -b', dev: 'vite' };
    const result = expandTaskTypes(detectNpmTasks(scripts), { scriptsByPath: { '': scripts } });
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    expect(result.tasks.map((task) => task.label)).toEqual(['npm: build', 'npm: dev']);
  });

  test('typescript detection dedupes, sorts, skips junk, build+watch each', () => {
    expect(
      detectTypescriptTasks([
        './tsconfig.json',
        'tsconfig.json',
        '../evil.json',
        'notes.txt',
        'packages/app/tsconfig.json',
      ]),
    ).toEqual([
      { type: 'typescript', tsconfig: 'packages/app/tsconfig.json', option: 'build' },
      { type: 'typescript', tsconfig: 'packages/app/tsconfig.json', option: 'watch' },
      { type: 'typescript', tsconfig: 'tsconfig.json', option: 'build' },
      { type: 'typescript', tsconfig: 'tsconfig.json', option: 'watch' },
    ]);
  });

  test('normaliseTaskPath rejects escapes and absolutes, keeps root empty', () => {
    expect(normaliseTaskPath('')).toBe('');
    expect(normaliseTaskPath('./a//b/')).toBe('a/b');
    expect(normaliseTaskPath('a\\b')).toBe('a/b');
    expect(normaliseTaskPath('a/../b')).toBeNull();
    expect(normaliseTaskPath('/a')).toBeNull();
    expect(normaliseTaskPath('C:/a')).toBeNull();
  });
});
