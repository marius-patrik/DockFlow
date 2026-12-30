import { describe, expect, test } from 'bun:test';
import {
  defaultTask,
  folderOpenTasks,
  resolvePresentation,
  resolveTaskRunPlan,
  type TaskDefinition,
  taskDependencies,
  taskGroup,
  taskPickerRows,
  validateTasks,
} from '../../../packages/client/src/lib/tasks/task-run-plan';

const build: TaskDefinition = {
  label: 'build',
  type: 'shell',
  command: 'bun run build',
  group: { kind: 'build', isDefault: true },
};
const testTask: TaskDefinition = { label: 'test', command: 'bun test', group: 'test' };
const lint: TaskDefinition = { label: 'lint', command: 'bun run lint' };

function stageLabels(plan: ReturnType<typeof resolveTaskRunPlan>): string[][] {
  if (!plan.ok) throw new Error(`expected plan, got ${JSON.stringify(plan.issues)}`);
  return plan.stages.map((stage) => stage.map((task) => task.label));
}

describe('tasks run-plan engine (VS Code §21, PLAN 45)', () => {
  test('normalises dependsOn and group shorthand', () => {
    expect(taskDependencies({ label: 'x', dependsOn: ' build ' })).toEqual(['build']);
    expect(taskDependencies({ label: 'x', dependsOn: ['a', 'a', ' b '] })).toEqual(['a', 'b']);
    expect(taskDependencies({ label: 'x' })).toEqual([]);
    expect(taskGroup(testTask)).toEqual({ kind: 'test' });
    expect(taskGroup(lint)).toEqual({ kind: 'none' });
  });

  test('presentation defaults match VS Code, overrides win', () => {
    expect(resolvePresentation(undefined)).toEqual({
      reveal: 'always',
      panel: 'shared',
      echo: true,
      focus: false,
      clear: false,
      close: false,
    });
    expect(resolvePresentation({ reveal: 'silent', panel: 'dedicated', clear: true })).toEqual({
      reveal: 'silent',
      panel: 'dedicated',
      echo: true,
      focus: false,
      clear: true,
      close: false,
    });
  });

  test('valid set passes; compound task needs no command', () => {
    expect(validateTasks([build, testTask, { label: 'ci', dependsOn: ['build', 'test'] }])).toEqual(
      [],
    );
  });

  test('named issues: duplicate, missing command, unknown/self dependency', () => {
    const codes = validateTasks([
      build,
      { ...build },
      { label: 'empty' },
      { label: 'bad-dep', command: 'x', dependsOn: 'nope' },
      { label: 'self', command: 'x', dependsOn: 'self' },
      { label: '  ' },
    ]).map((issue) => issue.code);
    expect(codes).toContain('duplicate-label');
    expect(codes).toContain('missing-command');
    expect(codes).toContain('unknown-dependency');
    expect(codes).toContain('self-dependency');
    expect(codes).toContain('missing-label');
  });

  test('named issues: invalid dependsOrder/group/runOn/instanceLimit', () => {
    const codes = validateTasks([
      {
        label: 'x',
        command: 'x',
        // Deliberately invalid values from hand-edited tasks.json.
        dependsOrder: 'random' as never,
        group: 'deploy' as never,
        runOptions: { runOn: 'save' as never, instanceLimit: 0 },
      },
    ]).map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'invalid-depends-order',
        'invalid-group',
        'invalid-run-on',
        'invalid-instance-limit',
      ]),
    );
  });

  test('dependency cycle is named with its path and blocks the plan', () => {
    const tasks: TaskDefinition[] = [
      { label: 'a', command: 'a', dependsOn: 'b' },
      { label: 'b', command: 'b', dependsOn: 'a' },
    ];
    const issues = validateTasks(tasks);
    expect(issues.some((issue) => issue.code === 'dependency-cycle')).toBe(true);
    expect(resolveTaskRunPlan(tasks, 'a').ok).toBe(false);
  });

  test('sequence order that contradicts a dependency is a cycle, not a deadlock', () => {
    // p needs q first, but x sequences p before q.
    const tasks: TaskDefinition[] = [
      { label: 'p', command: 'p', dependsOn: 'q' },
      { label: 'q', command: 'q' },
      { label: 'x', dependsOn: ['p', 'q'], dependsOrder: 'sequence' },
    ];
    expect(validateTasks(tasks).some((issue) => issue.code === 'dependency-cycle')).toBe(true);
    // The same graph in parallel is fine.
    const parallel = tasks.map((task) =>
      task.label === 'x' ? { ...task, dependsOrder: 'parallel' as const } : task,
    );
    expect(stageLabels(resolveTaskRunPlan(parallel, 'x'))).toEqual([['q'], ['p']]);
  });

  test('single task plans as one stage with resolved presentation', () => {
    const plan = resolveTaskRunPlan([build], 'build');
    expect(stageLabels(plan)).toEqual([['build']]);
    if (plan.ok) {
      expect(plan.stages[0]?.[0]).toMatchObject({
        type: 'shell',
        command: 'bun run build',
        args: [],
        isBackground: false,
      });
    }
  });

  test('sequence dependencies run in listed order, each its own stage', () => {
    const tasks = [build, lint, { label: 'ci', dependsOn: ['lint', 'build'] }];
    expect(stageLabels(resolveTaskRunPlan(tasks, 'ci'))).toEqual([['lint'], ['build']]);
  });

  test('parallel dependencies share a stage', () => {
    const tasks: TaskDefinition[] = [
      build,
      lint,
      { label: 'ci', dependsOn: ['build', 'lint'], dependsOrder: 'parallel' },
    ];
    expect(stageLabels(resolveTaskRunPlan(tasks, 'ci'))).toEqual([['build', 'lint']]);
  });

  test('diamond dependency runs once, before both branches', () => {
    const tasks: TaskDefinition[] = [
      { label: 'base', command: 'base' },
      { label: 'left', command: 'left', dependsOn: 'base' },
      { label: 'right', command: 'right', dependsOn: 'base' },
      { label: 'top', command: 'top', dependsOn: ['left', 'right'], dependsOrder: 'parallel' },
    ];
    expect(stageLabels(resolveTaskRunPlan(tasks, 'top'))).toEqual([
      ['base'],
      ['left', 'right'],
      ['top'],
    ]);
  });

  test('nested compound tasks flatten into stages, compound itself omitted', () => {
    const tasks: TaskDefinition[] = [
      build,
      testTask,
      lint,
      { label: 'check', dependsOn: ['lint', 'test'], dependsOrder: 'parallel' },
      { label: 'ci', dependsOn: ['build', 'check'] },
    ];
    // ci sequences build before check; check runs lint+test in parallel.
    expect(stageLabels(resolveTaskRunPlan(tasks, 'ci'))).toEqual([['build'], ['test', 'lint']]);
  });

  test('unknown task and invalid set fail closed with issues, no partial plan', () => {
    expect(resolveTaskRunPlan([build], 'nope')).toMatchObject({ ok: false });
    const bad = resolveTaskRunPlan([{ label: 'x', command: 'x', dependsOn: 'ghost' }], 'x');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues.map((issue) => issue.code)).toContain('unknown-dependency');
  });

  test('background flag and args carry into the plan', () => {
    const plan = resolveTaskRunPlan(
      [{ label: 'watch', command: 'bun', args: ['--watch'], isBackground: true }],
      'watch',
    );
    if (!plan.ok) throw new Error('expected plan');
    expect(plan.stages[0]?.[0]).toMatchObject({ args: ['--watch'], isBackground: true });
  });

  test('default build/test: isDefault wins, sole member, ambiguous, none', () => {
    const other: TaskDefinition = { label: 'build:prod', command: 'x', group: 'build' };
    expect(defaultTask([build, other], 'build')).toEqual({ kind: 'task', label: 'build' });
    expect(defaultTask([testTask], 'test')).toEqual({ kind: 'task', label: 'test' });
    expect(defaultTask([other, { ...other, label: 'build:dev' }], 'build')).toEqual({
      kind: 'ambiguous',
      candidates: ['build:prod', 'build:dev'],
    });
    expect(defaultTask([lint], 'build')).toEqual({ kind: 'none' });
    // Two isDefault flags are ambiguous, never a guess.
    expect(
      defaultTask([build, { ...other, group: { kind: 'build', isDefault: true } }], 'build').kind,
    ).toBe('ambiguous');
  });

  test('picker rows: hidden out, build/test first, default first in group', () => {
    const rows = taskPickerRows([
      lint,
      { label: 'secret', command: 'x', hide: true },
      testTask,
      { label: 'aaa-build', command: 'x', group: 'build' },
      build,
      { label: 'ci', dependsOn: ['build'] },
    ]);
    expect(rows.map((row) => row.label)).toEqual(['build', 'aaa-build', 'test', 'ci', 'lint']);
    expect(rows.find((row) => row.label === 'ci')?.compound).toBe(true);
    expect(rows.find((row) => row.label === 'build')?.isDefault).toBe(true);
  });

  test('folderOpen tasks are listed in definition order', () => {
    expect(
      folderOpenTasks([
        build,
        { label: 'watch', command: 'x', runOptions: { runOn: 'folderOpen' } },
        { label: 'serve', command: 'y', runOptions: { runOn: 'folderOpen', instanceLimit: 1 } },
      ]),
    ).toEqual(['watch', 'serve']);
  });
});
