/**
 * Tasks run-plan engine (VS Code parity §21 Tasks / §20 terminal
 * tasks, PLAN 45): the behaviour behind `tasks.json` beyond listing
 * labels — compound tasks (`dependsOn` + `dependsOrder`), default
 * build/test tasks (`group.isDefault`), presentation and runOptions
 * defaults, background/hidden tasks and `runOn: folderOpen`.
 *
 * Pure and fail-closed: an unknown dependency, a dependency cycle,
 * a duplicate label or a task with neither command nor dependencies
 * is a named issue and no plan is produced, never a partial run.
 * Problem-matcher parsing and terminal execution are separate
 * slices; this engine only decides what would run, in what stages.
 */

export type TaskType = 'shell' | 'process';
export type TaskGroupKind = 'build' | 'test' | 'none';
export type DependsOrder = 'sequence' | 'parallel';
export type TaskReveal = 'always' | 'silent' | 'never';
export type TaskPanel = 'shared' | 'dedicated' | 'new';
export type TaskRunOn = 'default' | 'folderOpen';

export interface TaskGroup {
  kind: TaskGroupKind;
  isDefault?: boolean | undefined;
}

export interface TaskPresentation {
  reveal?: TaskReveal | undefined;
  panel?: TaskPanel | undefined;
  echo?: boolean | undefined;
  focus?: boolean | undefined;
  clear?: boolean | undefined;
  close?: boolean | undefined;
}

export interface TaskRunOptions {
  runOn?: TaskRunOn | undefined;
  instanceLimit?: number | undefined;
}

export interface TaskDefinition {
  label: string;
  type?: TaskType | undefined;
  command?: string | undefined;
  args?: string[] | undefined;
  detail?: string | undefined;
  dependsOn?: string | string[] | undefined;
  dependsOrder?: DependsOrder | undefined;
  group?: TaskGroupKind | TaskGroup | undefined;
  presentation?: TaskPresentation | undefined;
  runOptions?: TaskRunOptions | undefined;
  isBackground?: boolean | undefined;
  hide?: boolean | undefined;
}

export interface TaskIssue {
  code:
    | 'missing-label'
    | 'duplicate-label'
    | 'missing-command'
    | 'unknown-dependency'
    | 'self-dependency'
    | 'dependency-cycle'
    | 'invalid-depends-order'
    | 'invalid-group'
    | 'invalid-run-on'
    | 'invalid-instance-limit'
    | 'unknown-task';
  message: string;
  label?: string | undefined;
}

export interface ResolvedPresentation {
  reveal: TaskReveal;
  panel: TaskPanel;
  echo: boolean;
  focus: boolean;
  clear: boolean;
  close: boolean;
}

export interface PlannedTask {
  label: string;
  type: TaskType;
  command: string;
  args: string[];
  isBackground: boolean;
  presentation: ResolvedPresentation;
}

export type TaskRunPlan =
  { ok: true; label: string; stages: PlannedTask[][] } | { ok: false; issues: TaskIssue[] };

const GROUP_KINDS: TaskGroupKind[] = ['build', 'test', 'none'];

/** Normalise `dependsOn` (string or list) to trimmed unique labels. */
export function taskDependencies(task: TaskDefinition): string[] {
  const raw = task.dependsOn === undefined ? [] : [task.dependsOn].flat();
  return [...new Set(raw.map((label) => label.trim()).filter(Boolean))];
}

/** Normalise `group` (string shorthand or object) with defaults. */
export function taskGroup(task: TaskDefinition): TaskGroup {
  if (task.group === undefined) return { kind: 'none' };
  if (typeof task.group === 'string') return { kind: task.group };
  return { kind: task.group.kind, isDefault: task.group.isDefault ?? false };
}

/** VS Code presentation defaults, overridden per task. */
export function resolvePresentation(
  presentation: TaskPresentation | undefined,
): ResolvedPresentation {
  return {
    reveal: presentation?.reveal ?? 'always',
    panel: presentation?.panel ?? 'shared',
    echo: presentation?.echo ?? true,
    focus: presentation?.focus ?? false,
    clear: presentation?.clear ?? false,
    close: presentation?.close ?? false,
  };
}

/** Execution-order edges: dependency before task; sequence siblings in order. */
function executionEdges(tasks: Map<string, TaskDefinition>): Map<string, string[]> {
  const edges = new Map<string, string[]>([...tasks.keys()].map((label) => [label, []]));
  for (const [label, task] of tasks) {
    const deps = taskDependencies(task).filter((dep) => tasks.has(dep) && dep !== label);
    for (const dep of deps) edges.get(dep)?.push(label);
    if ((task.dependsOrder ?? 'sequence') === 'sequence') {
      // Sequential means the whole subtree of one dependency finishes
      // before the next starts (a compound dependency expands), so
      // chain every task in subtree i before every task in i+1.
      const subtree = (root: string): string[] => {
        const seen = new Set<string>();
        const walk = (current: string) => {
          if (seen.has(current) || !tasks.has(current)) return;
          seen.add(current);
          for (const dep of taskDependencies(tasks.get(current) as TaskDefinition)) walk(dep);
        };
        walk(root);
        return [...seen];
      };
      for (let i = 0; i + 1 < deps.length; i++) {
        for (const from of subtree(deps[i] as string)) {
          for (const to of subtree(deps[i + 1] as string)) {
            if (from !== to) edges.get(from)?.push(to);
          }
        }
      }
    }
  }
  return edges;
}

function findCycle(edges: Map<string, string[]>, start: string): string[] | null {
  const path: string[] = [];
  const onPath = new Set<string>();
  const done = new Set<string>();
  const visit = (label: string): string[] | null => {
    if (onPath.has(label)) return [...path.slice(path.indexOf(label)), label];
    if (done.has(label)) return null;
    path.push(label);
    onPath.add(label);
    for (const next of edges.get(label) ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    path.pop();
    onPath.delete(label);
    done.add(label);
    return null;
  };
  return visit(start);
}

function validateTaskFields(
  task: TaskDefinition,
  label: string,
  byLabel: Map<string, TaskDefinition>,
  issues: TaskIssue[],
): void {
  const deps = taskDependencies(task);
  if (!task.command?.trim() && deps.length === 0) {
    issues.push({
      code: 'missing-command',
      message: `Task ${label} has neither a command nor dependsOn`,
      label,
    });
  }
  if (
    task.dependsOrder !== undefined &&
    task.dependsOrder !== 'sequence' &&
    task.dependsOrder !== 'parallel'
  ) {
    issues.push({
      code: 'invalid-depends-order',
      message: `Task ${label} dependsOrder must be sequence or parallel`,
      label,
    });
  }
  if (!GROUP_KINDS.includes(taskGroup(task).kind)) {
    issues.push({
      code: 'invalid-group',
      message: `Task ${label} group must be build, test or none`,
      label,
    });
  }
  const runOn = task.runOptions?.runOn;
  if (runOn !== undefined && runOn !== 'default' && runOn !== 'folderOpen') {
    issues.push({
      code: 'invalid-run-on',
      message: `Task ${label} runOptions.runOn must be default or folderOpen`,
      label,
    });
  }
  const limit = task.runOptions?.instanceLimit;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    issues.push({
      code: 'invalid-instance-limit',
      message: `Task ${label} instanceLimit must be a positive integer`,
      label,
    });
  }
  for (const dep of deps) {
    if (dep === label) {
      issues.push({
        code: 'self-dependency',
        message: `Task ${label} depends on itself`,
        label,
      });
    } else if (!byLabel.has(dep)) {
      issues.push({
        code: 'unknown-dependency',
        message: `Task ${label} depends on unknown task: ${dep}`,
        label,
      });
    }
  }
}

/** Validate a task set; every problem is a named issue. */
export function validateTasks(tasks: TaskDefinition[]): TaskIssue[] {
  const issues: TaskIssue[] = [];
  const byLabel = new Map<string, TaskDefinition>();
  for (const task of tasks) {
    const label = task.label.trim();
    if (!label) {
      issues.push({ code: 'missing-label', message: 'Task has no label' });
      continue;
    }
    if (byLabel.has(label)) {
      issues.push({
        code: 'duplicate-label',
        message: `Duplicate task label: ${label}`,
        label,
      });
    } else {
      byLabel.set(label, task);
    }
  }
  for (const task of tasks) {
    const label = task.label.trim();
    if (label) validateTaskFields(task, label, byLabel, issues);
  }
  const reported = new Set<string>();
  for (const label of byLabel.keys()) {
    const cycle = findCycle(executionEdges(byLabel), label);
    if (cycle) {
      const key = [...new Set(cycle)].sort().join('\0');
      if (!reported.has(key)) {
        reported.add(key);
        issues.push({
          code: 'dependency-cycle',
          message: `Task dependency cycle: ${cycle.join(' -> ')}`,
          label,
        });
      }
    }
  }
  return issues;
}

/**
 * Stage a task and its dependencies for execution. Stages run in
 * order; tasks inside a stage may run in parallel. `dependsOrder:
 * sequence` (the VS Code default) puts each dependency in its own
 * stage in listed order, `parallel` shares one stage. A task reached
 * through several paths (a diamond) runs once, at its earliest stage.
 * Compound tasks (dependsOn, no command) contribute no stage entry.
 */
export function resolveTaskRunPlan(tasks: TaskDefinition[], label: string): TaskRunPlan {
  const issues = validateTasks(tasks);
  const byLabel = new Map(tasks.map((task) => [task.label.trim(), task]));
  if (!byLabel.has(label.trim())) {
    issues.push({ code: 'unknown-task', message: `Unknown task: ${label}`, label });
  }
  if (issues.length > 0) return { ok: false, issues };

  // Stage = longest path in the execution-order graph (dependency
  // before task, sequence siblings chained), restricted to tasks
  // reachable from the requested label. A diamond task gets one
  // stage: the latest its constraints require.
  const reachable = new Set<string>();
  const collect = (taskLabel: string) => {
    if (reachable.has(taskLabel)) return;
    reachable.add(taskLabel);
    for (const dep of taskDependencies(byLabel.get(taskLabel) as TaskDefinition)) collect(dep);
  };
  collect(label.trim());
  const edges = executionEdges(byLabel);
  const predecessors = new Map<string, string[]>(
    [...reachable].map((taskLabel) => [taskLabel, []]),
  );
  for (const [from, tos] of edges) {
    if (!reachable.has(from)) continue;
    for (const to of tos) {
      if (reachable.has(to)) predecessors.get(to)?.push(from);
    }
  }
  const depth = new Map<string, number>();
  const depthOf = (taskLabel: string): number => {
    const cached = depth.get(taskLabel);
    if (cached !== undefined) return cached;
    let value = 0;
    for (const pred of predecessors.get(taskLabel) ?? []) {
      value = Math.max(value, depthOf(pred) + 1);
    }
    depth.set(taskLabel, value);
    return value;
  };
  for (const taskLabel of reachable) depthOf(taskLabel);

  const maxDepth = Math.max(0, ...depth.values());
  const stages: PlannedTask[][] = Array.from({ length: maxDepth + 1 }, () => []);
  const ordered = [...depth.entries()].sort(
    (a, b) =>
      a[1] - b[1] ||
      tasks.findIndex((t) => t.label.trim() === a[0]) -
        tasks.findIndex((t) => t.label.trim() === b[0]),
  );
  for (const [taskLabel, taskDepth] of ordered) {
    const task = byLabel.get(taskLabel) as TaskDefinition;
    if (!task.command?.trim()) continue; // compound task: no own stage entry
    stages[taskDepth]?.push({
      label: taskLabel,
      type: task.type ?? 'shell',
      command: task.command.trim(),
      args: task.args ?? [],
      isBackground: task.isBackground ?? false,
      presentation: resolvePresentation(task.presentation),
    });
  }
  return { ok: true, label: label.trim(), stages: stages.filter((stage) => stage.length > 0) };
}

export type DefaultTaskResult =
  { kind: 'task'; label: string } | { kind: 'ambiguous'; candidates: string[] } | { kind: 'none' };

/**
 * The default build/test task: an explicit `group.isDefault` wins,
 * otherwise a sole group member is the default, otherwise the
 * picker must ask (ambiguous) — VS Code never guesses.
 */
export function defaultTask(tasks: TaskDefinition[], group: 'build' | 'test'): DefaultTaskResult {
  const members = tasks.filter((task) => taskGroup(task).kind === group && !task.hide);
  const defaults = members.filter((task) => taskGroup(task).isDefault);
  if (defaults.length === 1) return { kind: 'task', label: (defaults[0] as TaskDefinition).label };
  if (defaults.length > 1) {
    return { kind: 'ambiguous', candidates: defaults.map((task) => task.label) };
  }
  if (members.length === 1) return { kind: 'task', label: (members[0] as TaskDefinition).label };
  if (members.length > 1) {
    return { kind: 'ambiguous', candidates: members.map((task) => task.label) };
  }
  return { kind: 'none' };
}

export interface TaskPickerRow {
  label: string;
  detail: string;
  group: TaskGroupKind;
  isDefault: boolean;
  isBackground: boolean;
  compound: boolean;
}

const GROUP_ORDER: Record<TaskGroupKind, number> = { build: 0, test: 1, none: 2 };

/** Rows for the Run Task picker: hidden tasks out, build/test first. */
export function taskPickerRows(tasks: TaskDefinition[]): TaskPickerRow[] {
  return tasks
    .filter((task) => task.label.trim() && !task.hide)
    .map((task) => ({
      label: task.label.trim(),
      detail: task.detail ?? task.command?.trim() ?? '',
      group: taskGroup(task).kind,
      isDefault: taskGroup(task).isDefault ?? false,
      isBackground: task.isBackground ?? false,
      compound: !task.command?.trim() && taskDependencies(task).length > 0,
    }))
    .sort(
      (a, b) =>
        GROUP_ORDER[a.group] - GROUP_ORDER[b.group] ||
        Number(b.isDefault) - Number(a.isDefault) ||
        a.label.localeCompare(b.label),
    );
}

/** Tasks VS Code starts automatically when the folder opens. */
export function folderOpenTasks(tasks: TaskDefinition[]): string[] {
  return tasks
    .filter((task) => task.runOptions?.runOn === 'folderOpen' && task.label.trim())
    .map((task) => task.label.trim());
}
