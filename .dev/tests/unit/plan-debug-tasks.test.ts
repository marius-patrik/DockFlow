import { describe, expect, test } from 'bun:test';
import { planDebugTasks } from '../../../packages/client/src/lib/plan-debug-tasks';

const tasks = [
  { label: 'prepare', type: 'shell', command: 'bun install' },
  {
    label: 'build',
    type: 'process',
    command: '$' + '{workspaceFolder}/scripts/build.sh',
    args: ['--mode', 'debug'],
    dependsOn: 'prepare',
    dependsOrder: 'sequence' as const,
  },
  { label: 'watch-tsc', type: 'typescript' },
  { label: 'cleanup', type: 'npm', args: ['run', 'clean'] },
  { label: 'unused-duplicate', type: 'shell', command: 'true' },
  { label: 'unused-duplicate', type: 'shell', command: 'false' },
];

describe('planDebugTasks (VS Code §12/§21)', () => {
  test('orders compound preLaunch, member preLaunch, then postDebug with policies', () => {
    const plan = planDebugTasks({
      tasks,
      launch: {
        name: 'App + worker',
        preLaunchTask: 'prepare',
        configurations: [
          { name: 'Launch app', preLaunchTask: 'build', postDebugTask: 'cleanup' },
          { name: 'Attach worker', preLaunchTask: 'build', postDebugTask: 'cleanup' },
        ],
      },
      variables: { workspaceFolder: '/repo' },
    });
    expect(plan.ok).toBe(true);
    expect(plan.issues).toEqual([]);
    expect(
      plan.steps.map((step) => [step.phase, step.owner, step.label, step.failurePolicy]),
    ).toEqual([
      ['preLaunch', 'App + worker', 'prepare', 'block-launch'],
      ['preLaunch', 'Launch app', 'build', 'block-launch'],
      ['postDebug', 'Launch app', 'cleanup', 'report-only'],
    ]);
    expect(plan.steps[1]).toEqual({
      phase: 'preLaunch',
      owner: 'Launch app',
      label: 'build',
      type: 'process',
      command: '/repo/scripts/build.sh',
      args: ['--mode', 'debug'],
      dependsOn: ['prepare'],
      dependsOrder: 'sequence',
      failurePolicy: 'block-launch',
    });
    // npm task: command synthesised by the run-plan layer, args kept.
    expect(plan.steps[2]?.command).toBeUndefined();
    expect(plan.steps[2]?.args).toEqual(['run', 'clean']);
  });

  test('accepts ResolvedLaunch preLaunchTasks verbatim and reuses a task across phases', () => {
    const plan = planDebugTasks({
      tasks,
      launch: {
        name: 'Launch app',
        preLaunchTasks: ['prepare', 'watch-tsc'],
        configurations: [{ name: 'Launch app', postDebugTask: 'prepare' }],
      },
    });
    expect(plan.ok).toBe(true);
    expect(plan.steps.map((step) => `${step.phase}:${step.label}:${step.type}`)).toEqual([
      'preLaunch:prepare:shell',
      'preLaunch:watch-tsc:typescript',
      'postDebug:prepare:shell',
    ]);
    expect(plan.steps[1]?.command).toBeUndefined();
    expect(plan.steps[1]?.dependsOrder).toBe('parallel');
  });

  test('no task references plans no steps and is ok', () => {
    expect(planDebugTasks({ tasks, launch: { name: 'Plain' } })).toEqual({
      name: 'Plain',
      ok: true,
      steps: [],
      issues: [],
    });
  });

  test('unknown, empty and duplicate references fail closed with named issues', () => {
    const plan = planDebugTasks({
      tasks: [...tasks, { label: 'build', type: 'shell', command: 'make' }],
      launch: {
        name: 'Broken',
        preLaunchTasks: ['missing', '  ', 'build'],
        configurations: [{ name: 'Broken', postDebugTask: 'also-missing' }],
      },
    });
    expect(plan.ok).toBe(false);
    expect(plan.steps).toEqual([]);
    expect(plan.issues.map((issue) => [issue.code, issue.phase, issue.label])).toEqual([
      ['unknown-task', 'preLaunch', 'missing'],
      ['empty-task-reference', 'preLaunch', undefined],
      ['duplicate-task-label', 'preLaunch', 'build'],
      ['unknown-task', 'postDebug', 'also-missing'],
    ]);
  });

  test('dependency closure: unknown dependency and cycle are named, composite task is valid', () => {
    const composite = planDebugTasks({
      tasks: [
        { label: 'all', dependsOn: ['prepare', 'build'], dependsOrder: 'sequence' as const },
        ...tasks,
      ],
      launch: { name: 'Launch app', preLaunchTasks: ['all'] },
      variables: { workspaceFolder: '/repo' },
    });
    expect(composite.ok).toBe(true);
    expect(composite.steps[0]?.command).toBeUndefined();
    expect(composite.steps[0]?.dependsOn).toEqual(['prepare', 'build']);

    const broken = planDebugTasks({
      tasks: [
        { label: 'a', type: 'shell', command: 'a', dependsOn: 'b' },
        { label: 'b', type: 'shell', command: 'b', dependsOn: ['a', 'ghost'] },
      ],
      launch: { name: 'Launch app', preLaunchTasks: ['a'] },
    });
    expect(broken.ok).toBe(false);
    expect(broken.steps).toEqual([]);
    expect(broken.issues.map((issue) => issue.code)).toEqual([
      'task-dependency-cycle',
      'unknown-task',
    ]);
    expect(broken.issues[0]?.message).toBe('task dependency cycle: a -> b -> a');
  });

  test('command-less shell task and unresolved variables fail closed', () => {
    const plan = planDebugTasks({
      tasks: [
        { label: 'empty-shell', type: 'shell' },
        { label: 'needs-file', type: 'shell', command: 'run', args: ['$' + '{file}'] },
      ],
      launch: {
        name: 'Launch app',
        preLaunchTasks: ['empty-shell', 'needs-file'],
      },
    });
    expect(plan.ok).toBe(false);
    expect(plan.steps).toEqual([]);
    expect(plan.issues.map((issue) => [issue.code, issue.label])).toEqual([
      ['task-without-command', 'empty-shell'],
      ['unresolved-variable', 'needs-file'],
    ]);
  });
});
