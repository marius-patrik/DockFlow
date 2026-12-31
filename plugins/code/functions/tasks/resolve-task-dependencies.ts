/**
 * Task dependencies (VS Code `tasks.json` `dependsOn` /
 * `dependsOrder`): resolve the tasks that must run before a target
 * task, as parallelisable waves. Pure — running the tasks, problem
 * matchers, task groups and `preLaunchTask` wiring remain elsewhere.
 *
 * Fail-closed with named issues: an unknown target or dependency, a
 * duplicate label, a dependency cycle, or an invalid
 * `dependsOrder` yields no waves at all, never a partial order that
 * would run the target before a dependency it declared.
 */

export interface TaskDependencyNode {
  label: string;
  dependsOn?: string | string[] | undefined;
  /** VS Code default is `parallel`. */
  dependsOrder?: string | undefined;
}

export interface TaskDependencyIssue {
  code:
    | 'unknown-task'
    | 'unknown-dependency'
    | 'duplicate-label'
    | 'dependency-cycle'
    | 'invalid-depends-order';
  message: string;
  /** Label the issue belongs to, when known. */
  label?: string | undefined;
}

export interface ResolvedTaskDependencies {
  /** Waves in run order; tasks inside one wave may run in parallel. */
  waves: string[][];
  /** Flattened waves: every dependency before its dependent, target last. */
  order: string[];
  issues: TaskDependencyIssue[];
}

function dependenciesOf(node: TaskDependencyNode): string[] {
  const raw =
    typeof node.dependsOn === 'string'
      ? [node.dependsOn]
      : Array.isArray(node.dependsOn)
        ? node.dependsOn
        : [];
  const seen = new Set<string>();
  const dependencies: string[] = [];
  for (const entry of raw) {
    const label = typeof entry === 'string' ? entry.trim() : '';
    if (!label || seen.has(label)) continue;
    seen.add(label);
    dependencies.push(label);
  }
  return dependencies;
}

type ByLabel = Map<string, TaskDependencyNode>;
type Dependencies = Map<string, string[]>;

function indexTasks(tasks: readonly TaskDependencyNode[], issues: TaskDependencyIssue[]): ByLabel {
  const byLabel: ByLabel = new Map();
  for (const task of tasks) {
    const label = typeof task.label === 'string' ? task.label.trim() : '';
    if (!label) continue;
    if (byLabel.has(label)) {
      issues.push({ code: 'duplicate-label', message: `duplicate task label "${label}"`, label });
      continue;
    }
    byLabel.set(label, task);
  }
  return byLabel;
}

/** Collect the reachable subgraph from `target`, checking every edge. */
function collectDependencies(
  byLabel: ByLabel,
  target: string,
  issues: TaskDependencyIssue[],
): Dependencies {
  const dependencies: Dependencies = new Map();
  const visit = (label: string, stack: string[]): void => {
    if (dependencies.has(label)) return;
    const node = byLabel.get(label);
    if (!node) return;
    if (
      node.dependsOrder !== undefined &&
      node.dependsOrder !== 'parallel' &&
      node.dependsOrder !== 'sequence'
    ) {
      issues.push({
        code: 'invalid-depends-order',
        message: `"${label}" dependsOrder must be "parallel" or "sequence"`,
        label,
      });
    }
    const deps = dependenciesOf(node);
    dependencies.set(label, deps);
    for (const dep of deps) {
      if (!byLabel.has(dep)) {
        issues.push({
          code: 'unknown-dependency',
          message: `"${label}" depends on unknown task "${dep}"`,
          label,
        });
      } else if (stack.includes(dep)) {
        issues.push({
          code: 'dependency-cycle',
          message: `task dependency cycle: ${[...stack, dep].join(' -> ')}`,
          label: dep,
        });
      } else {
        visit(dep, [...stack, dep]);
      }
    }
  };
  visit(target, [target]);
  return dependencies;
}

function subtreeOf(dependencies: Dependencies, root: string, into: Set<string>): Set<string> {
  if (into.has(root)) return into;
  into.add(root);
  for (const dep of dependencies.get(root) ?? []) subtreeOf(dependencies, dep, into);
  return into;
}

/**
 * Precedence edges (later -> tasks that must finish first): each
 * dependency before its dependent, plus, for
 * `dependsOrder: "sequence"`, each listed dependency's whole
 * subtree serialised after the previous dependency.
 */
function precedenceEdges(byLabel: ByLabel, dependencies: Dependencies): Map<string, Set<string>> {
  const before = new Map<string, Set<string>>();
  const addEdge = (earlier: string, later: string): void => {
    if (earlier === later) return;
    const set = before.get(later) ?? new Set<string>();
    set.add(earlier);
    before.set(later, set);
  };
  for (const [label, deps] of dependencies) {
    for (const dep of deps) addEdge(dep, label);
    if (byLabel.get(label)?.dependsOrder !== 'sequence') continue;
    for (let index = 1; index < deps.length; index++) {
      const earlier = deps[index - 1];
      const later = deps[index];
      if (earlier === undefined || later === undefined) continue;
      const earlierSubtree = subtreeOf(dependencies, earlier, new Set());
      for (const node of subtreeOf(dependencies, later, new Set())) {
        // Shared dependencies already ran for `earlier`; edging
        // back into them would fabricate a cycle.
        if (!earlierSubtree.has(node)) addEdge(earlier, node);
      }
    }
  }
  return before;
}

function buildWaves(
  dependencies: Dependencies,
  before: Map<string, Set<string>>,
  target: string,
): string[][] {
  // Wave = longest precedence chain ending at the task. The graph
  // is acyclic here (cycles returned earlier), so memoised DFS ends.
  const waveOf = new Map<string, number>();
  const wave = (label: string): number => {
    const cached = waveOf.get(label);
    if (cached !== undefined) return cached;
    const predecessors = before.get(label);
    const value =
      predecessors === undefined || predecessors.size === 0
        ? 0
        : Math.max(...[...predecessors].map((predecessor) => wave(predecessor) + 1));
    waveOf.set(label, value);
    return value;
  };
  // Deterministic order inside a wave: first mention in a
  // dependency-first walk from the target.
  const mentionOrder: string[] = [];
  const mentioned = new Set<string>();
  const walk = (label: string): void => {
    if (mentioned.has(label)) return;
    mentioned.add(label);
    for (const dep of dependencies.get(label) ?? []) walk(dep);
    mentionOrder.push(label);
  };
  walk(target);
  const waves: string[][] = [];
  for (const label of mentionOrder) {
    const index = wave(label);
    while (waves.length <= index) waves.push([]);
    waves[index]?.push(label);
  }
  return waves;
}

export function resolveTaskDependencies(
  tasks: readonly TaskDependencyNode[],
  targetLabel: string,
): ResolvedTaskDependencies {
  const issues: TaskDependencyIssue[] = [];
  const byLabel = indexTasks(tasks, issues);
  const target = targetLabel.trim();
  if (!byLabel.has(target)) {
    issues.push({
      code: 'unknown-task',
      message: `no task labelled "${target}"`,
      label: target || undefined,
    });
  }
  if (issues.length > 0) return { waves: [], order: [], issues };
  const dependencies = collectDependencies(byLabel, target, issues);
  if (issues.length > 0) return { waves: [], order: [], issues };
  const waves = buildWaves(dependencies, precedenceEdges(byLabel, dependencies), target);
  return { waves, order: waves.flat(), issues };
}
