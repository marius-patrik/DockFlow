import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Workspace tasks (VS Code `workbench.action.tasks.runTask`): pure
 * parser over the active workspace's `package.json` scripts and
 * `.vscode/tasks.json`. Either text may be null (file absent) or
 * junk — the result is simply fewer tasks, never a throw.
 */
export interface WorkspaceTask {
  /** Stable slug for the dynamic command id (`tasks.run.<id>`). */
  id: string;
  label: string;
  /** Shell line run in the terminal panel. */
  command: string;
  source: 'package' | 'tasks-json';
  /** VS Code task group (`group: "build" | "test" | { kind, isDefault }`). */
  group?: 'build' | 'test' | undefined;
  /** True when the group object marks this the default build/test task. */
  isDefaultGroupTask?: boolean | undefined;
  /** VS Code `detail` description shown beside the label in the picker. */
  detail?: string | undefined;
}

/** Normalise a tasks.json `group` value; junk/`"none"` yields no group. */
function parseTaskGroup(raw: unknown): Pick<WorkspaceTask, 'group' | 'isDefaultGroupTask'> {
  const kind =
    typeof raw === 'string'
      ? raw
      : typeof raw === 'object' && raw !== null
        ? (raw as Record<string, unknown>).kind
        : undefined;
  if (kind !== 'build' && kind !== 'test') return {};
  const isDefault =
    typeof raw === 'object' && raw !== null
      ? (raw as Record<string, unknown>).isDefault === true
      : false;
  return { group: kind, isDefaultGroupTask: isDefault };
}

function slugify(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'task'
  );
}

/** Single-quote a shell argument only when it needs it. */
function shellQuote(arg: string): string {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}

function parseJsonObject(text: string | null): Record<string, unknown> | null {
  if (!text) return null;
  try {
    // tasks.json is JSONC in VS Code; strip // and /* */ comments
    // outside strings well enough for hand-written task files.
    const stripped = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const parsed: unknown = JSON.parse(stripped);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch (error) {
    ignoreCaughtError(
      'parse workspace task file',
      error,
      'hand-edited or junk JSON yields fewer tasks, never a throw',
    );
    return null;
  }
}

/** One tasks.json entry as label/command/meta; hidden/junk yields null. */
function parseTasksJsonEntry(entry: unknown): {
  label: string;
  command: string;
  meta: Pick<WorkspaceTask, 'group' | 'isDefaultGroupTask' | 'detail'>;
} | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const task = entry as Record<string, unknown>;
  // VS Code `hide: true` tasks stay out of the Run Task picker
  // (they exist to be referenced, not picked directly).
  if (task.hide === true) return null;
  const args = Array.isArray(task.args)
    ? task.args.filter((arg): arg is string => typeof arg === 'string')
    : [];
  return {
    label: typeof task.label === 'string' ? task.label : '',
    command: [typeof task.command === 'string' ? task.command : '', ...args.map(shellQuote)].join(
      ' ',
    ),
    meta: {
      ...parseTaskGroup(task.group),
      detail:
        typeof task.detail === 'string' && task.detail.trim() ? task.detail.trim() : undefined,
    },
  };
}

export function parseWorkspaceTasks(
  packageJsonText: string | null,
  tasksJsonText: string | null,
): WorkspaceTask[] {
  const tasks: WorkspaceTask[] = [];
  const seen = new Set<string>();
  const push = (
    label: string,
    command: string,
    source: WorkspaceTask['source'],
    meta: Pick<WorkspaceTask, 'group' | 'isDefaultGroupTask' | 'detail'> = {},
  ) => {
    const trimmedLabel = label.trim();
    const trimmedCommand = command.trim();
    if (!trimmedLabel || !trimmedCommand) return;
    let id = slugify(trimmedLabel);
    if (seen.has(id)) id = `${id}-${source}`;
    if (seen.has(id)) return;
    seen.add(id);
    tasks.push({ id, label: trimmedLabel, command: trimmedCommand, source, ...meta });
  };

  const packageJson = parseJsonObject(packageJsonText);
  const scripts = packageJson?.scripts;
  if (typeof scripts === 'object' && scripts !== null && !Array.isArray(scripts)) {
    for (const [name, script] of Object.entries(scripts)) {
      if (typeof script === 'string' && script.trim()) {
        push(name, `bun run ${shellQuote(name)}`, 'package');
      }
    }
  }

  const tasksJson = parseJsonObject(tasksJsonText);
  const entries = tasksJson?.tasks;
  if (Array.isArray(entries)) {
    for (const entry of entries) {
      const parsed = parseTasksJsonEntry(entry);
      if (parsed) push(parsed.label, parsed.command, 'tasks-json', parsed.meta);
    }
  }

  return tasks;
}
