/**
 * Debug attach process picker (VS Code parity §12, PLAN 45): the
 * engine behind attach configurations whose `processId` is
 * `"${command:pickProcess}"` — parsing the host process list
 * (Unix `ps`, Windows `tasklist` CSV), ranking/filtering it for the
 * picker, and resolving a launch config's `processId` value to a
 * concrete pid, a picker request, or a named refusal. Pure, shared
 * client/server; enumerating processes on the host and rendering
 * the picker remain wiring.
 *
 * Fail-closed with named issues: a malformed process-list line, a
 * duplicate pid, a `processId` naming a pid that is not running, or
 * an unrecognised `processId` value is reported, never silently
 * attached to. System processes (pid 0/1, kernel threads) and
 * explicitly excluded pids (the picker host itself, its ancestors)
 * stay out of the picker unless the caller opts them back in.
 */

export interface DebugProcess {
  pid: number;
  ppid?: number | undefined;
  /** Short executable name, e.g. 'node'. */
  name: string;
  /** Full command line when the host reports one. */
  commandLine?: string | undefined;
  user?: string | undefined;
  cpuPercent?: number | undefined;
  /** Resident memory in bytes when reported. */
  memoryBytes?: number | undefined;
}

export interface ProcessPickerIssue {
  code:
    | 'malformed-line'
    | 'invalid-pid'
    | 'duplicate-pid'
    | 'missing-name'
    | 'process-not-found'
    | 'invalid-process-id'
    | 'unknown-command-variable';
  message: string;
  pid?: number | undefined;
  line?: number | undefined;
}

export interface ProcessListResult {
  processes: DebugProcess[];
  issues: ProcessPickerIssue[];
}

/** The launch.json variable that opens the process picker. */
export const PICK_PROCESS_VARIABLE = '$' + '{command:pickProcess}';

/** Kernel threads report as `[kthreadd]`; pid 0/1 are never targets. */
export function isSystemProcess(process: DebugProcess): boolean {
  return process.pid <= 1 || /^\[.*\]$/.test(process.name.trim());
}

/** Executable basename of a command line's first token. */
export function processNameFromCommand(commandLine: string): string {
  const trimmed = commandLine.trim();
  const quoted = /^"([^"]+)"|^'([^']+)'/.exec(trimmed);
  const unquoted = quoted?.[1] ?? quoted?.[2] ?? trimmed.split(/\s+/)[0] ?? '';
  const base = unquoted.split(/[\\/]/).filter(Boolean).pop() ?? '';
  return base.replace(/\.(exe|com|bat)$/i, '');
}

function finiteNumber(text: string): number | undefined {
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * Parse `ps -eo pid,ppid,user,%cpu,rss,args` output (header line
 * optional). RSS is KiB in `ps` output and converts to bytes.
 * Malformed lines are named issues; the rest still parse.
 */
export function parseUnixProcessList(text: string): ProcessListResult {
  const processes: DebugProcess[] = [];
  const issues: ProcessPickerIssue[] = [];
  const seen = new Set<number>();
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = (lines[index] ?? '').trim();
    if (!line || /^PID\b/i.test(line)) continue;
    const match = /^(\d+)\s+(\d+)\s+(\S+)\s+([\d.]+)\s+(\d+)\s+(.+)$/.exec(line);
    if (!match) {
      issues.push({
        code: 'malformed-line',
        message: `unparseable ps line: ${line.slice(0, 80)}`,
        line: index + 1,
      });
      continue;
    }
    const pid = Number.parseInt(match[1] ?? '', 10);
    const commandLine = (match[6] ?? '').trim();
    const rssKib = finiteNumber(match[5] ?? '');
    addProcess(
      processes,
      issues,
      seen,
      {
        pid,
        ppid: Number.parseInt(match[2] ?? '', 10),
        name: processNameFromCommand(commandLine),
        commandLine,
        user: match[3],
        cpuPercent: finiteNumber(match[4] ?? ''),
        memoryBytes: rssKib === undefined ? undefined : rssKib * 1024,
      },
      index + 1,
    );
  }
  return { processes, issues };
}

/** Split one CSV record, honouring double-quoted fields. */
function splitCsvRecord(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i] ?? '';
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields.map((value) => value.trim());
}

/**
 * Parse Windows `tasklist /FO CSV` output. Columns are located by
 * header name (`Image Name`, `PID`, `Mem Usage`, optionally
 * `User Name` from `/V`); memory like `12,340 K` converts to bytes.
 */
export function parseWindowsProcessList(text: string): ProcessListResult {
  const processes: DebugProcess[] = [];
  const issues: ProcessPickerIssue[] = [];
  const seen = new Set<number>();
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const header = splitCsvRecord(lines[0] ?? '').map((name) => name.toLowerCase());
  const column = (name: string) => header.indexOf(name);
  const nameAt = column('image name');
  const pidAt = column('pid');
  if (nameAt < 0 || pidAt < 0) {
    return {
      processes,
      issues: [
        { code: 'malformed-line', message: 'tasklist header lacks Image Name/PID', line: 1 },
      ],
    };
  }
  const memoryAt = column('mem usage');
  const userAt = column('user name');
  for (let index = 1; index < lines.length; index++) {
    const fields = splitCsvRecord(lines[index] ?? '');
    const pid = Number.parseInt(fields[pidAt] ?? '', 10);
    const rawName = fields[nameAt] ?? '';
    const memoryText = memoryAt >= 0 ? (fields[memoryAt] ?? '') : '';
    const memoryKib = finiteNumber(memoryText.replace(/[^0-9.]/g, ''));
    addProcess(
      processes,
      issues,
      seen,
      {
        pid,
        name: rawName.replace(/\.(exe|com|bat)$/i, ''),
        user: userAt >= 0 ? fields[userAt] || undefined : undefined,
        memoryBytes: memoryKib === undefined ? undefined : memoryKib * 1024,
      },
      index + 1,
    );
  }
  return { processes, issues };
}

function addProcess(
  processes: DebugProcess[],
  issues: ProcessPickerIssue[],
  seen: Set<number>,
  process: DebugProcess,
  line: number,
): void {
  if (!Number.isSafeInteger(process.pid) || process.pid < 0) {
    issues.push({ code: 'invalid-pid', message: `invalid pid on line ${line}`, line });
    return;
  }
  if (!process.name) {
    issues.push({
      code: 'missing-name',
      message: `process ${process.pid} has no executable name`,
      pid: process.pid,
      line,
    });
    return;
  }
  if (seen.has(process.pid)) {
    issues.push({
      code: 'duplicate-pid',
      message: `pid ${process.pid} reported more than once; first entry kept`,
      pid: process.pid,
      line,
    });
    return;
  }
  seen.add(process.pid);
  processes.push(process);
}

/** Validate a process list from any source; same named issues. */
export function validateProcesses(processes: readonly DebugProcess[]): ProcessPickerIssue[] {
  const kept: DebugProcess[] = [];
  const issues: ProcessPickerIssue[] = [];
  const seen = new Set<number>();
  processes.forEach((process, index) => {
    addProcess(kept, issues, seen, process, index + 1);
  });
  return issues;
}

export type ProcessSort = 'relevance' | 'name' | 'pid' | 'cpu' | 'memory';

export interface ProcessPickerOptions {
  /** Free-text filter over name, command line, user and pid. */
  query?: string | undefined;
  /** Include pid 0/1 and kernel threads (default false). */
  includeSystem?: boolean | undefined;
  /** Pids never offered, e.g. the picker host and its ancestors. */
  excludePids?: readonly number[] | undefined;
  /** Only processes owned by this user, when known. */
  user?: string | undefined;
  sort?: ProcessSort | undefined;
}

function isSubsequence(needle: string, haystack: string): boolean {
  let at = 0;
  for (const char of haystack) {
    if (char === needle[at]) at++;
    if (at === needle.length) return true;
  }
  return needle.length === 0;
}

/**
 * Relevance of a process to a picker query: exact name beats name
 * prefix beats name substring beats subsequence, then command-line
 * and user/pid matches. 0 means no match.
 */
export function processMatchScore(process: DebugProcess, query: string): number {
  const needle = query.trim().toLowerCase();
  if (!needle) return 1;
  const name = process.name.toLowerCase();
  if (name === needle) return 100;
  if (name.startsWith(needle)) return 80;
  if (name.includes(needle)) return 60;
  if (String(process.pid) === needle) return 55;
  if (isSubsequence(needle, name)) return 40;
  const command = (process.commandLine ?? '').toLowerCase();
  if (command.includes(needle)) return 30;
  if ((process.user ?? '').toLowerCase() === needle) return 20;
  if (String(process.pid).startsWith(needle)) return 10;
  return 0;
}

/** Processes the picker offers, filtered and ordered. */
export function pickerProcesses(
  processes: readonly DebugProcess[],
  options: ProcessPickerOptions = {},
): DebugProcess[] {
  const excluded = new Set(options.excludePids ?? []);
  const query = options.query ?? '';
  const scored = processes
    .filter((process) => options.includeSystem === true || !isSystemProcess(process))
    .filter((process) => !excluded.has(process.pid))
    .filter((process) => options.user === undefined || process.user === options.user)
    .map((process) => ({ process, score: processMatchScore(process, query) }))
    .filter((entry) => entry.score > 0);
  const sort = options.sort ?? (query.trim() ? 'relevance' : 'name');
  const byName = (a: DebugProcess, b: DebugProcess) =>
    a.name.localeCompare(b.name) || a.pid - b.pid;
  scored.sort((a, b) => {
    switch (sort) {
      case 'relevance':
        return b.score - a.score || byName(a.process, b.process);
      case 'pid':
        return a.process.pid - b.process.pid;
      case 'cpu':
        return (
          (b.process.cpuPercent ?? -1) - (a.process.cpuPercent ?? -1) ||
          byName(a.process, b.process)
        );
      case 'memory':
        return (
          (b.process.memoryBytes ?? -1) - (a.process.memoryBytes ?? -1) ||
          byName(a.process, b.process)
        );
      default:
        return byName(a.process, b.process);
    }
  });
  return scored.map((entry) => entry.process);
}

export interface ProcessPickerEntry {
  pid: number;
  label: string;
  description: string;
  detail?: string | undefined;
  system: boolean;
}

/** Human memory size for picker descriptions, e.g. `12.3 MB`. */
export function formatProcessMemory(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const rounded = unit === 0 ? String(Math.round(value)) : value.toFixed(1);
  return `${rounded} ${units[unit]}`;
}

/** Picker rows: name, `pid · user · cpu · memory`, command detail. */
export function processPickerEntries(
  processes: readonly DebugProcess[],
  options: ProcessPickerOptions = {},
): ProcessPickerEntry[] {
  return pickerProcesses(processes, options).map((process) => {
    const parts = [`pid ${process.pid}`];
    if (process.user) parts.push(process.user);
    if (process.cpuPercent !== undefined) parts.push(`${process.cpuPercent.toFixed(1)}% CPU`);
    if (process.memoryBytes !== undefined) parts.push(formatProcessMemory(process.memoryBytes));
    return {
      pid: process.pid,
      label: process.name,
      description: parts.join(' · '),
      detail: process.commandLine,
      system: isSystemProcess(process),
    };
  });
}

export interface ProcessTreeRow {
  process: DebugProcess;
  depth: number;
}

/**
 * Parent/child rows for a process-tree picker: roots are processes
 * whose parent is absent from the list; children follow their
 * parent, name-ordered, cycle-safe (a ppid cycle is cut, its
 * members still appear once as roots).
 */
export function processTreeRows(processes: readonly DebugProcess[]): ProcessTreeRow[] {
  const byPid = new Map(processes.map((process) => [process.pid, process]));
  const children = new Map<number, DebugProcess[]>();
  const roots: DebugProcess[] = [];
  for (const process of processes) {
    const parent =
      process.ppid !== undefined && process.ppid !== process.pid
        ? byPid.get(process.ppid)
        : undefined;
    if (parent) {
      const siblings = children.get(parent.pid) ?? [];
      siblings.push(process);
      children.set(parent.pid, siblings);
    } else {
      roots.push(process);
    }
  }
  const byName = (a: DebugProcess, b: DebugProcess) =>
    a.name.localeCompare(b.name) || a.pid - b.pid;
  const rows: ProcessTreeRow[] = [];
  const visited = new Set<number>();
  const walk = (process: DebugProcess, depth: number) => {
    if (visited.has(process.pid)) return;
    visited.add(process.pid);
    rows.push({ process, depth });
    for (const child of [...(children.get(process.pid) ?? [])].sort(byName)) {
      walk(child, depth + 1);
    }
  };
  for (const root of [...roots].sort(byName)) walk(root, 0);
  // Anything unvisited sits in a ppid cycle; surface it as roots.
  for (const process of [...processes].sort(byName)) walk(process, 0);
  return rows;
}

export type AttachProcessPlan =
  | { kind: 'resolved'; pid: number; process: DebugProcess }
  | { kind: 'pick'; entries: ProcessPickerEntry[] }
  | { kind: 'refused'; issues: ProcessPickerIssue[] };

/**
 * Resolve an attach config's `processId` value against the running
 * processes: a numeric pid (number or numeric string) must name a
 * running, non-excluded process; `"${command:pickProcess}"` yields
 * the picker entries, or resolves once `pickedPid` is supplied.
 * Anything else is a named refusal — never a silent attach.
 */
export function planAttachProcess(
  processId: unknown,
  processes: readonly DebugProcess[],
  options: ProcessPickerOptions & { pickedPid?: number | undefined } = {},
): AttachProcessPlan {
  const excluded = new Set(options.excludePids ?? []);
  const resolvePid = (pid: number): AttachProcessPlan => {
    const process = processes.find((candidate) => candidate.pid === pid);
    if (!process || excluded.has(pid)) {
      return {
        kind: 'refused',
        issues: [
          {
            code: 'process-not-found',
            message: `no attachable process with pid ${pid}`,
            pid,
          },
        ],
      };
    }
    return { kind: 'resolved', pid, process };
  };
  if (typeof processId === 'number') {
    if (!Number.isSafeInteger(processId) || processId <= 0) {
      return {
        kind: 'refused',
        issues: [{ code: 'invalid-process-id', message: `invalid processId ${processId}` }],
      };
    }
    return resolvePid(processId);
  }
  if (typeof processId === 'string') {
    const value = processId.trim();
    if (value === PICK_PROCESS_VARIABLE) {
      if (options.pickedPid !== undefined) return resolvePid(options.pickedPid);
      return { kind: 'pick', entries: processPickerEntries(processes, options) };
    }
    if (/^\d+$/.test(value)) return resolvePid(Number.parseInt(value, 10));
    if (value.startsWith('$' + '{command:')) {
      return {
        kind: 'refused',
        issues: [
          {
            code: 'unknown-command-variable',
            message: `unsupported command variable in processId: ${value}`,
          },
        ],
      };
    }
  }
  return {
    kind: 'refused',
    issues: [
      {
        code: 'invalid-process-id',
        message: `processId must be a pid or "${PICK_PROCESS_VARIABLE}"`,
      },
    ],
  };
}
