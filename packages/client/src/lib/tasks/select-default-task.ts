import type { WorkspaceTask } from './parse-workspace-tasks';

/**
 * Default build/test task (VS Code parity §21: run build/test task
 * keybindings): the task whose group object marks it `isDefault`
 * wins; failing that, a group with exactly one member resolves to
 * that member. Several unmarked members are ambiguous — return null
 * so the caller opens the picker instead of guessing, and a group
 * with no members is likewise null. Pure; wiring the keybindings
 * to this selection remains.
 */
export function selectDefaultTask(
  tasks: readonly WorkspaceTask[],
  group: 'build' | 'test',
): WorkspaceTask | null {
  const members = tasks.filter((task) => task.group === group);
  const marked = members.find((task) => task.isDefaultGroupTask === true);
  if (marked) return marked;
  return members.length === 1 ? (members[0] ?? null) : null;
}
