import { describe, expect, test } from 'bun:test';
import { parseWorkspaceTasks } from '@dockflow/plugin-code/functions/tasks/parse-workspace-tasks';
import { selectDefaultTask } from '@dockflow/plugin-code/functions/tasks/select-default-task';

const tasksJson = (tasks: unknown[]) => JSON.stringify({ version: '2.0.0', tasks });

describe('vscode tasks group/default/hide (row48aq)', () => {
  test('parses group string, group object with isDefault, and detail', () => {
    const tasks = parseWorkspaceTasks(
      null,
      tasksJson([
        { label: 'compile', command: 'bun build', group: 'build', detail: 'full build' },
        {
          label: 'compile fast',
          command: 'bun build --fast',
          group: { kind: 'build', isDefault: true },
        },
        { label: 'unit', command: 'bun test', group: { kind: 'test' } },
        { label: 'lint', command: 'bun lint', group: 'none' },
        { label: 'junk group', command: 'true', group: { kind: 'deploy', isDefault: true } },
      ]),
    );
    expect(tasks.map((task) => [task.label, task.group, task.isDefaultGroupTask])).toEqual([
      ['compile', 'build', false],
      ['compile fast', 'build', true],
      ['unit', 'test', false],
      ['lint', undefined, undefined],
      ['junk group', undefined, undefined],
    ]);
    expect(tasks[0]?.detail).toBe('full build');
    expect(tasks[1]?.detail).toBeUndefined();
  });

  test('hide:true tasks stay out of the picker list', () => {
    const tasks = parseWorkspaceTasks(
      null,
      tasksJson([
        { label: 'visible', command: 'true' },
        { label: 'hidden helper', command: 'true', hide: true },
        { label: 'hide junk', command: 'true', hide: 'yes' },
      ]),
    );
    expect(tasks.map((task) => task.label)).toEqual(['visible', 'hide junk']);
  });

  test('selectDefaultTask: isDefault wins over other group members', () => {
    const tasks = parseWorkspaceTasks(
      null,
      tasksJson([
        { label: 'compile', command: 'bun build', group: 'build' },
        {
          label: 'compile fast',
          command: 'bun build --fast',
          group: { kind: 'build', isDefault: true },
        },
      ]),
    );
    expect(selectDefaultTask(tasks, 'build')?.label).toBe('compile fast');
  });

  test('selectDefaultTask: sole group member resolves, ambiguity and empty are null', () => {
    const tasks = parseWorkspaceTasks(
      JSON.stringify({ scripts: { build: 'bun build' } }),
      tasksJson([
        { label: 'unit', command: 'bun test', group: 'test' },
        { label: 'compile a', command: 'make a', group: 'build' },
        { label: 'compile b', command: 'make b', group: 'build' },
      ]),
    );
    expect(selectDefaultTask(tasks, 'test')?.label).toBe('unit');
    // Two unmarked build members: ambiguous, picker decides.
    expect(selectDefaultTask(tasks, 'build')).toBeNull();
    expect(selectDefaultTask([], 'build')).toBeNull();
    // Package scripts carry no group, so they never auto-select.
    expect(selectDefaultTask(tasks.slice(0, 1), 'build')).toBeNull();
  });
});
