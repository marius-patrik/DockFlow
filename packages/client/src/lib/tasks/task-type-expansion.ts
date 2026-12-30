/**
 * Task-type expansion engine (VS Code parity §21 Tasks, PLAN 45):
 * the `npm` and `typescript` task types from `tasks.json`, plus the
 * auto-detected tasks VS Code derives from `package.json` scripts and
 * `tsconfig*.json` files.
 *
 * A typed task is shorthand, never a command of its own: expansion
 * rewrites it to the plain shell task VS Code would run —
 * `{ type: 'npm', script: 'build' }` becomes `npm run build` labelled
 * `npm: build`, and `{ type: 'typescript', tsconfig: 'tsconfig.json',
 * option: 'watch' }` becomes `tsc --watch -p tsconfig.json` labelled
 * `tsc: watch - tsconfig.json`, background, with the `$tsc-watch`
 * problem matcher. `shell`/`process` tasks pass through unchanged so
 * a whole `tasks.json` list expands in one call; any other `type` is
 * an extension-contributed task type and is refused by name, never
 * silently run as shell.
 *
 * Pure and fail-closed: a missing script/tsconfig, a script the
 * supplied `package.json` does not define, a tsconfig outside the
 * supplied set, an absolute or `..`-escaping path, or two tasks
 * expanding to the same label are named issues and no task list is
 * produced. Context is optional — without it, expansion trusts the
 * definition (the files may live on a host this engine cannot see);
 * with it, references are checked against it. Terminal execution and
 * problem-matcher parsing are separate slices; this engine only
 * decides the command line, label, cwd and defaults.
 */

export type TaskSourceType = 'shell' | 'process' | 'npm' | 'typescript';
export type NpmPackageManager = 'npm' | 'yarn' | 'pnpm';
export type TypescriptOption = 'build' | 'watch';
export type ExpandedTaskGroupKind = 'build' | 'test' | 'none';

export interface ExpandedTaskGroup {
  kind: ExpandedTaskGroupKind;
  isDefault?: boolean | undefined;
}

/** One `tasks.json` entry, before expansion. Unknown keys are ignored. */
export interface TaskTypeDefinition {
  label?: string | undefined;
  type?: string | undefined;
  detail?: string | undefined;
  command?: string | undefined;
  args?: string[] | undefined;
  /** npm: the `package.json` script name. */
  script?: string | undefined;
  /** npm: folder (relative to the workspace) holding `package.json`. */
  path?: string | undefined;
  /** typescript: path to the tsconfig, relative to the workspace. */
  tsconfig?: string | undefined;
  /** typescript: `build` (default) or `watch`. */
  option?: string | undefined;
  group?: ExpandedTaskGroupKind | ExpandedTaskGroup | undefined;
  problemMatcher?: string | string[] | undefined;
  isBackground?: boolean | undefined;
  hide?: boolean | undefined;
}

export interface TaskExpansionContext {
  /** `npm.packageManager`; defaults to `npm`. */
  packageManager?: NpmPackageManager | undefined;
  /**
   * Known scripts keyed by package folder (`''` = workspace root),
   * script name → command text. When present, an npm task's folder
   * and script must exist in it.
   */
  scriptsByPath?: Record<string, Record<string, string>> | undefined;
  /** Known tsconfig paths. When present, a typescript task must name one. */
  tsconfigs?: string[] | undefined;
}

export interface ExpandedTask {
  label: string;
  /** The `type` the definition declared, before expansion. */
  sourceType: TaskSourceType;
  /** Expanded tasks always run through a shell command line. */
  type: 'shell';
  command: string;
  args: string[];
  /** Workspace-relative folder to run in; absent = workspace root. */
  cwd?: string | undefined;
  detail: string;
  problemMatchers: string[];
  isBackground: boolean;
  group: ExpandedTaskGroup;
  hide: boolean;
}

export interface TaskExpansionIssue {
  code:
    | 'missing-label'
    | 'missing-command'
    | 'missing-script'
    | 'invalid-script'
    | 'unknown-script'
    | 'unknown-package-path'
    | 'missing-tsconfig'
    | 'invalid-tsconfig'
    | 'unknown-tsconfig'
    | 'invalid-option'
    | 'invalid-path'
    | 'invalid-args'
    | 'invalid-group'
    | 'unsupported-task-type'
    | 'duplicate-label';
  message: string;
  label?: string | undefined;
}

export type TaskExpansion =
  { ok: true; tasks: ExpandedTask[] } | { ok: false; issues: TaskExpansionIssue[] };

const GROUP_KINDS: ExpandedTaskGroupKind[] = ['build', 'test', 'none'];

/**
 * Normalise a workspace-relative path: forward slashes, no leading
 * `./`, no trailing slash, `.` segments dropped. Returns null for
 * absolute paths and any `..` segment — a task must not escape the
 * workspace it was declared in. `''` means the workspace root.
 */
export function normaliseTaskPath(path: string): string | null {
  const trimmed = path.trim().replace(/\\/g, '/');
  if (/^([a-zA-Z]:)?\//.test(trimmed)) return null;
  const segments = trimmed.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.some((segment) => segment === '..')) return null;
  return segments.join('/');
}

function shellQuote(arg: string): string {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}

/** The command line as shown in the picker detail / terminal echo. */
export function expandedCommandLine(task: Pick<ExpandedTask, 'command' | 'args'>): string {
  return [task.command, ...task.args.map(shellQuote)].join(' ');
}

function issue(
  code: TaskExpansionIssue['code'],
  message: string,
  label?: string,
): TaskExpansionIssue {
  return label === undefined ? { code, message } : { code, message, label };
}

function resolveGroup(
  definition: TaskTypeDefinition,
  fallback: ExpandedTaskGroup,
  issues: TaskExpansionIssue[],
): ExpandedTaskGroup {
  if (definition.group === undefined) return fallback;
  const kind = typeof definition.group === 'string' ? definition.group : definition.group.kind;
  if (!GROUP_KINDS.includes(kind)) {
    issues.push(issue('invalid-group', `Task group "${String(kind)}" is not build, test or none.`));
    return fallback;
  }
  return typeof definition.group === 'string'
    ? { kind }
    : { kind, isDefault: definition.group.isDefault ?? false };
}

function resolveMatchers(definition: TaskTypeDefinition, fallback: string[]): string[] {
  if (definition.problemMatcher === undefined) return fallback;
  const raw = Array.isArray(definition.problemMatcher)
    ? definition.problemMatcher
    : [definition.problemMatcher];
  return raw.filter((matcher) => typeof matcher === 'string' && matcher.trim() !== '');
}

function resolveArgs(
  definition: TaskTypeDefinition,
  issues: TaskExpansionIssue[],
  label: string | undefined,
): string[] {
  if (definition.args === undefined) return [];
  if (!Array.isArray(definition.args) || definition.args.some((arg) => typeof arg !== 'string')) {
    issues.push(issue('invalid-args', 'Task args must be a list of strings.', label));
    return [];
  }
  return [...definition.args];
}

function expandNpm(
  definition: TaskTypeDefinition,
  context: TaskExpansionContext,
  issues: TaskExpansionIssue[],
): ExpandedTask | null {
  const script = definition.script?.trim() ?? '';
  if (!script) {
    issues.push(issue('missing-script', 'An npm task must name a script.', definition.label));
    return null;
  }
  if (/[\s;|&$`"'\\]/.test(script)) {
    issues.push(issue('invalid-script', `npm script name "${script}" is not a plain script name.`));
    return null;
  }
  const folder = normaliseTaskPath(definition.path ?? '');
  if (folder === null) {
    issues.push(
      issue(
        'invalid-path',
        `npm task path "${definition.path}" must stay inside the workspace.`,
        definition.label,
      ),
    );
    return null;
  }
  let scriptText: string | undefined;
  if (context.scriptsByPath !== undefined) {
    const scripts = context.scriptsByPath[folder];
    if (scripts === undefined) {
      issues.push(
        issue(
          'unknown-package-path',
          `No package.json is known at "${folder || '.'}" for npm script "${script}".`,
          definition.label,
        ),
      );
      return null;
    }
    scriptText = scripts[script];
    if (scriptText === undefined) {
      issues.push(
        issue(
          'unknown-script',
          `package.json at "${folder || '.'}" has no "${script}" script.`,
          definition.label,
        ),
      );
      return null;
    }
  }
  const manager = context.packageManager ?? 'npm';
  const extra = resolveArgs(definition, issues, definition.label);
  // npm and pnpm only forward arguments after `--`; yarn passes them
  // straight through to the script.
  const args = [
    'run',
    script,
    ...(extra.length === 0 ? [] : manager === 'yarn' ? extra : ['--', ...extra]),
  ];
  const label = definition.label?.trim() || `npm: ${script}${folder ? ` - ${folder}` : ''}`;
  return {
    label,
    sourceType: 'npm',
    type: 'shell',
    command: manager,
    args,
    cwd: folder === '' ? undefined : folder,
    detail: definition.detail?.trim() || scriptText || `${manager} run ${script}`,
    problemMatchers: resolveMatchers(definition, []),
    isBackground: definition.isBackground ?? script === 'watch',
    group: resolveGroup(
      definition,
      script === 'build' || script === 'compile'
        ? { kind: 'build' }
        : script === 'test'
          ? { kind: 'test' }
          : { kind: 'none' },
      issues,
    ),
    hide: definition.hide ?? false,
  };
}

function expandTypescript(
  definition: TaskTypeDefinition,
  context: TaskExpansionContext,
  issues: TaskExpansionIssue[],
): ExpandedTask | null {
  const rawTsconfig = definition.tsconfig?.trim() ?? '';
  if (!rawTsconfig) {
    issues.push(
      issue('missing-tsconfig', 'A typescript task must name a tsconfig.', definition.label),
    );
    return null;
  }
  const tsconfig = normaliseTaskPath(rawTsconfig);
  if (tsconfig === null || !tsconfig.endsWith('.json')) {
    issues.push(
      issue(
        'invalid-tsconfig',
        `tsconfig "${rawTsconfig}" must be a workspace-relative .json path.`,
        definition.label,
      ),
    );
    return null;
  }
  if (
    context.tsconfigs !== undefined &&
    !context.tsconfigs.some((known) => normaliseTaskPath(known) === tsconfig)
  ) {
    issues.push(
      issue('unknown-tsconfig', `No tsconfig is known at "${tsconfig}".`, definition.label),
    );
    return null;
  }
  const option = definition.option ?? 'build';
  if (option !== 'build' && option !== 'watch') {
    issues.push(
      issue(
        'invalid-option',
        `typescript task option "${option}" is not build or watch.`,
        definition.label,
      ),
    );
    return null;
  }
  const watch = option === 'watch';
  const args = [
    ...(watch ? ['--watch'] : []),
    '-p',
    tsconfig,
    ...resolveArgs(definition, issues, definition.label),
  ];
  const label = definition.label?.trim() || `tsc: ${option} - ${tsconfig}`;
  return {
    label,
    sourceType: 'typescript',
    type: 'shell',
    command: 'tsc',
    args,
    detail: definition.detail?.trim() || expandedCommandLine({ command: 'tsc', args }),
    problemMatchers: resolveMatchers(definition, [watch ? '$tsc-watch' : '$tsc']),
    isBackground: definition.isBackground ?? watch,
    group: resolveGroup(definition, { kind: 'build' }, issues),
    hide: definition.hide ?? false,
  };
}

function expandShellLike(
  definition: TaskTypeDefinition,
  sourceType: 'shell' | 'process',
  issues: TaskExpansionIssue[],
): ExpandedTask | null {
  const label = definition.label?.trim() ?? '';
  if (!label) {
    issues.push(issue('missing-label', `A ${sourceType} task must have a label.`));
    return null;
  }
  const command = definition.command?.trim() ?? '';
  if (!command) {
    issues.push(issue('missing-command', `Task "${label}" has no command.`, label));
    return null;
  }
  const args = resolveArgs(definition, issues, label);
  return {
    label,
    sourceType,
    type: 'shell',
    command,
    args,
    detail: definition.detail?.trim() || expandedCommandLine({ command, args }),
    problemMatchers: resolveMatchers(definition, []),
    isBackground: definition.isBackground ?? false,
    group: resolveGroup(definition, { kind: 'none' }, issues),
    hide: definition.hide ?? false,
  };
}

/**
 * Expand every definition, all-or-nothing; any issue (including two
 * tasks expanding to one label, which `dependsOn`/`preLaunchTask`
 * could not tell apart) fails the whole list with every issue named.
 */
export function expandTaskTypes(
  definitions: TaskTypeDefinition[],
  context: TaskExpansionContext = {},
): TaskExpansion {
  const issues: TaskExpansionIssue[] = [];
  const tasks: ExpandedTask[] = [];
  for (const definition of definitions) {
    const type = definition.type ?? 'shell';
    const task =
      type === 'npm'
        ? expandNpm(definition, context, issues)
        : type === 'typescript'
          ? expandTypescript(definition, context, issues)
          : type === 'shell' || type === 'process'
            ? expandShellLike(definition, type, issues)
            : null;
    if (
      task === null &&
      type !== 'npm' &&
      type !== 'typescript' &&
      type !== 'shell' &&
      type !== 'process'
    ) {
      issues.push(
        issue(
          'unsupported-task-type',
          `Task type "${type}" is contributed by an extension and cannot be expanded.`,
          definition.label,
        ),
      );
    }
    if (task !== null) tasks.push(task);
  }
  const seen = new Set<string>();
  for (const task of tasks) {
    if (seen.has(task.label)) {
      issues.push(
        issue('duplicate-label', `Two tasks expand to the label "${task.label}".`, task.label),
      );
    }
    seen.add(task.label);
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, tasks };
}

/**
 * The npm tasks VS Code auto-detects from one `package.json`: one per
 * script, in declaration order, junk entries skipped. `build`/
 * `compile` land in the build group, `test` in the test group and a
 * `watch` script is a background task — the same defaults expansion
 * applies, stated here so a picker can show them before expansion.
 */
export function detectNpmTasks(
  scripts: Record<string, unknown> | null | undefined,
  path = '',
): TaskTypeDefinition[] {
  if (!scripts || typeof scripts !== 'object') return [];
  const folder = normaliseTaskPath(path);
  if (folder === null) return [];
  const definitions: TaskTypeDefinition[] = [];
  for (const [script, text] of Object.entries(scripts)) {
    if (typeof text !== 'string' || text.trim() === '' || /[\s;|&$`"'\\]/.test(script)) {
      continue;
    }
    definitions.push({
      type: 'npm',
      script,
      ...(folder === '' ? {} : { path: folder }),
      detail: text,
      ...(script === 'build' || script === 'compile'
        ? { group: { kind: 'build' as const } }
        : script === 'test'
          ? { group: { kind: 'test' as const } }
          : {}),
      ...(script === 'watch' ? { isBackground: true } : {}),
    });
  }
  return definitions;
}

/**
 * The typescript tasks VS Code auto-detects: a build and a watch task
 * per tsconfig. Paths are normalised, de-duplicated and sorted;
 * anything that is not a workspace-relative `.json` path is skipped
 * (detection is junk-tolerant, expansion is the fail-closed step).
 */
export function detectTypescriptTasks(tsconfigPaths: string[]): TaskTypeDefinition[] {
  const known = [
    ...new Set(
      tsconfigPaths
        .map((path) => normaliseTaskPath(path))
        .filter((path): path is string => path?.endsWith('.json') ?? false),
    ),
  ].sort();
  return known.flatMap((tsconfig) => [
    { type: 'typescript', tsconfig, option: 'build' },
    { type: 'typescript', tsconfig, option: 'watch' },
  ]);
}
