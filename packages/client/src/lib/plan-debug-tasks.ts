import type { LaunchVariables } from '@dockflow/plugin-code/functions/debug-launch';
import { substituteLaunchVariables } from './substitute-launch-variables';

/**
 * preLaunchTask / postDebugTask planning (VS Code parity §12 + §21):
 * turn the task references on a resolved launch (compound first, then
 * member configurations, as `resolveLaunch` orders them) plus the
 * per-configuration `postDebugTask` references into one ordered,
 * validated execution plan over the workspace task definitions.
 *
 * Pure engine only: terminal execution wiring and the debug adapter
 * remain. Each step carries the task run-plan shape
 * (`label` / `type` / `command` / `args`, plus `dependsOn` /
 * `dependsOrder` when the definition declares them) so the task
 * run-plan layer can expand a step — including composite tasks that
 * only declare `dependsOn` — before anything reaches a terminal.
 * Dependency expansion itself belongs to that layer; this plan
 * validates the transitive dependency closure (unknown labels and
 * cycles are named issues) without reordering it.
 *
 * Fail-closed; any issue (unknown or duplicate task label, a task
 * with nothing to run, an empty reference, a dependency cycle, an
 * unresolved `${...}` variable in command/args) yields `ok: false`
 * and no steps, so a caller can never launch after a half-valid
 * preLaunchTask plan. A task referenced twice in one phase is
 * planned once, at its first reference; the same task may still run
 * in both phases. preLaunch steps block the launch on failure,
 * postDebug steps run after the session ends and only report.
 */

export interface DebugTaskDefinition {
  label: string;
  /** VS Code task type: `shell`, `process`, `npm`, `typescript`, … */
  type?: string | undefined;
  command?: string | undefined;
  args?: string[] | undefined;
  dependsOn?: string | string[] | undefined;
  dependsOrder?: 'parallel' | 'sequence' | undefined;
}

export interface DebugTaskLaunch {
  /** Configuration or compound name the plan belongs to. */
  name: string;
  /**
   * Ordered preLaunchTask references, compound task before member
   * tasks — exactly `ResolvedLaunch.preLaunchTasks`.
   */
  preLaunchTasks?: readonly string[] | undefined;
  /**
   * Compound-level preLaunchTask. Used, before member tasks, only
   * when `preLaunchTasks` is not supplied.
   */
  preLaunchTask?: string | undefined;
  /** Configurations being started, in start order. */
  configurations?:
    | ReadonlyArray<{
        name: string;
        preLaunchTask?: string | undefined;
        postDebugTask?: string | undefined;
      }>
    | undefined;
  /** Compound-level postDebugTask, run after member tasks when set. */
  postDebugTask?: string | undefined;
}

export interface DebugTaskStep {
  phase: 'preLaunch' | 'postDebug';
  /** Launch or configuration name that referenced the task. */
  owner: string;
  label: string;
  type: string;
  command?: string | undefined;
  args: string[];
  dependsOn: string[];
  dependsOrder: 'parallel' | 'sequence';
  /** preLaunch failure blocks the launch; postDebug only reports. */
  failurePolicy: 'block-launch' | 'report-only';
}

export interface DebugTaskIssue {
  code:
    | 'empty-task-reference'
    | 'unknown-task'
    | 'duplicate-task-label'
    | 'task-without-command'
    | 'task-dependency-cycle'
    | 'unresolved-variable';
  message: string;
  phase: 'preLaunch' | 'postDebug';
  owner: string;
  label?: string | undefined;
}

export interface DebugTaskPlan {
  name: string;
  ok: boolean;
  /** preLaunch steps first, then postDebug steps; empty when !ok. */
  steps: DebugTaskStep[];
  issues: DebugTaskIssue[];
}

const trimmed = (value: string | undefined): string => value?.trim() ?? '';

function dependencyLabels(definition: DebugTaskDefinition): string[] {
  const raw = definition.dependsOn;
  const list = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  return list.map((label) => label.trim()).filter((label) => label !== '');
}

/** Task types whose command is synthesised by the run-plan layer. */
const SYNTHESISED_COMMAND_TYPES = new Set(['npm', 'typescript']);

interface DebugTaskReference {
  phase: DebugTaskStep['phase'];
  owner: string;
  reference: string;
}

function collectReferences(launch: DebugTaskLaunch): DebugTaskReference[] {
  return [
    ...(launch.preLaunchTasks !== undefined
      ? launch.preLaunchTasks.map((reference) => ({
          phase: 'preLaunch' as const,
          owner: launch.name,
          reference,
        }))
      : [
          ...(launch.preLaunchTask !== undefined
            ? [
                {
                  phase: 'preLaunch' as const,
                  owner: launch.name,
                  reference: launch.preLaunchTask,
                },
              ]
            : []),
          ...(launch.configurations ?? [])
            .filter((config) => config.preLaunchTask !== undefined)
            .map((config) => ({
              phase: 'preLaunch' as const,
              owner: config.name,
              reference: config.preLaunchTask as string,
            })),
        ]),
    ...(launch.configurations ?? [])
      .filter((config) => config.postDebugTask !== undefined)
      .map((config) => ({
        phase: 'postDebug' as const,
        owner: config.name,
        reference: config.postDebugTask as string,
      })),
    ...(launch.postDebugTask !== undefined
      ? [{ phase: 'postDebug' as const, owner: launch.name, reference: launch.postDebugTask }]
      : []),
  ];
}

export function planDebugTasks(input: {
  tasks: readonly DebugTaskDefinition[];
  launch: DebugTaskLaunch;
  variables?: LaunchVariables | undefined;
}): DebugTaskPlan {
  const { launch } = input;
  const variables = input.variables ?? {};
  const issues: DebugTaskIssue[] = [];

  const byLabel = new Map<string, DebugTaskDefinition>();
  const duplicateLabels = new Set<string>();
  for (const task of input.tasks) {
    const label = trimmed(task.label);
    if (label === '') continue;
    if (byLabel.has(label)) duplicateLabels.add(label);
    else byLabel.set(label, task);
  }

  const references = collectReferences(launch);

  const steps: DebugTaskStep[] = [];
  const plannedInPhase = new Set<string>();

  const validateClosure = (
    label: string,
    phase: DebugTaskStep['phase'],
    owner: string,
    stack: string[],
    checked: Set<string>,
  ): void => {
    if (stack.includes(label)) {
      issues.push({
        code: 'task-dependency-cycle',
        message: `task dependency cycle: ${[...stack, label].join(' -> ')}`,
        phase,
        owner,
        label,
      });
      return;
    }
    if (checked.has(label)) return;
    checked.add(label);
    const definition = byLabel.get(label);
    if (!definition) return;
    for (const dependency of dependencyLabels(definition)) {
      if (!byLabel.has(dependency)) {
        issues.push({
          code: 'unknown-task',
          message: `"${label}" depends on unknown task "${dependency}"`,
          phase,
          owner,
          label: dependency,
        });
        continue;
      }
      if (duplicateLabels.has(dependency)) {
        issues.push({
          code: 'duplicate-task-label',
          message: `task label "${dependency}" is defined more than once`,
          phase,
          owner,
          label: dependency,
        });
        continue;
      }
      validateClosure(dependency, phase, owner, [...stack, label], checked);
    }
  };

  for (const { phase, owner, reference } of references) {
    const label = reference.trim();
    if (label === '') {
      issues.push({
        code: 'empty-task-reference',
        message: `"${owner}" names an empty ${phase === 'preLaunch' ? 'preLaunchTask' : 'postDebugTask'}`,
        phase,
        owner,
      });
      continue;
    }
    const phaseKey = `${phase}:${label}`;
    if (plannedInPhase.has(phaseKey)) continue;
    plannedInPhase.add(phaseKey);

    if (duplicateLabels.has(label)) {
      issues.push({
        code: 'duplicate-task-label',
        message: `task label "${label}" is defined more than once`,
        phase,
        owner,
        label,
      });
      continue;
    }
    const definition = byLabel.get(label);
    if (!definition) {
      issues.push({
        code: 'unknown-task',
        message: `"${owner}" references unknown task "${label}"`,
        phase,
        owner,
        label,
      });
      continue;
    }

    const type = trimmed(definition.type) || 'shell';
    const dependsOn = dependencyLabels(definition);
    const rawCommand = trimmed(definition.command);
    if (rawCommand === '' && dependsOn.length === 0 && !SYNTHESISED_COMMAND_TYPES.has(type)) {
      issues.push({
        code: 'task-without-command',
        message: `task "${label}" has no command, no dependsOn and type "${type}" synthesises none`,
        phase,
        owner,
        label,
      });
      continue;
    }

    validateClosure(label, phase, owner, [], new Set());

    const substitute = (value: string): string => {
      const result = substituteLaunchVariables(value, variables);
      for (const variable of result.unresolved) {
        issues.push({
          code: 'unresolved-variable',
          message: `task "${label}" uses unresolved variable "\${${variable}}"`,
          phase,
          owner,
          label,
        });
      }
      return result.value;
    };

    steps.push({
      phase,
      owner,
      label,
      type,
      command: rawCommand === '' ? undefined : substitute(rawCommand),
      args: (definition.args ?? []).map(substitute),
      dependsOn,
      dependsOrder: definition.dependsOrder ?? 'parallel',
      failurePolicy: phase === 'preLaunch' ? 'block-launch' : 'report-only',
    });
  }

  const uniqueIssues = issues.filter(
    (issue, index) =>
      issues.findIndex(
        (other) =>
          other.code === issue.code &&
          other.phase === issue.phase &&
          other.owner === issue.owner &&
          other.label === issue.label &&
          other.message === issue.message,
      ) === index,
  );
  const ok = uniqueIssues.length === 0;
  return { name: launch.name, ok, steps: ok ? steps : [], issues: uniqueIssues };
}
