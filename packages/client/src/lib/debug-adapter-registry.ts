/**
 * Debug adapter registry (VS Code parity §12, PLAN 48): the
 * `contributes.debuggers` model behind a launch configuration's
 * `type` — which adapter program (or runtime + program) actually
 * starts, per platform, with which arguments, environment and cwd.
 * Pure, shared client/server; spawning the adapter and speaking DAP
 * to it live elsewhere (debug-adapter.ts), as do launch.json parsing
 * (debug-launch.ts) and the session/view state (debug-session.ts).
 *
 * Fail-closed with named issues: a contribution with no type or
 * label, a duplicate type, a launch type no contribution provides,
 * an adapter with neither program nor runtime, and a `${variable}`
 * nobody supplied are all reported by name and produce no descriptor
 * — never a guessed command. Platform overrides (`win` / `darwin` /
 * `linux`, as in VS Code) merge field by field over the base
 * contribution, so a platform block that only swaps the program
 * keeps the base arguments and environment.
 */

export type DebugPlatform = 'win32' | 'darwin' | 'linux';

export interface DebugAdapterProgram {
  /** Adapter executable/script, e.g. `./out/debugAdapter.js`. */
  program?: string | undefined;
  /** Runtime that runs `program`, e.g. `node`. */
  runtime?: string | undefined;
  /** Arguments for the runtime, before the program path. */
  runtimeArgs?: string[] | undefined;
  /** Arguments for the adapter program itself. */
  args?: string[] | undefined;
  /** Extra environment for the adapter process. */
  env?: Record<string, string> | undefined;
  /** Working directory for the adapter process. */
  cwd?: string | undefined;
}

export interface DebugConfigurationSnippet {
  label: string;
  description?: string | undefined;
  /** The launch configuration body the snippet inserts. */
  body: Record<string, unknown>;
}

export interface DebuggerContribution extends DebugAdapterProgram {
  /** Launch configuration `type` this adapter serves, e.g. `node`. */
  type: string;
  label: string;
  /** Language ids this debugger is offered for. */
  languages?: string[] | undefined;
  win?: DebugAdapterProgram | undefined;
  darwin?: DebugAdapterProgram | undefined;
  linux?: DebugAdapterProgram | undefined;
  /** Adapter-specific `${name}` defaults for substitution. */
  variables?: Record<string, string> | undefined;
  /** Configurations offered when creating a launch.json. */
  initialConfigurations?: Record<string, unknown>[] | undefined;
  configurationSnippets?: DebugConfigurationSnippet[] | undefined;
}

export interface DebugAdapterIssue {
  code:
    | 'not-a-list'
    | 'not-an-object'
    | 'missing-type'
    | 'missing-label'
    | 'duplicate-type'
    | 'invalid-field'
    | 'unknown-type'
    | 'no-adapter-program'
    | 'unresolved-variable';
  message: string;
  type?: string | undefined;
}

export interface ResolvedDebugAdapter {
  type: string;
  label: string;
  /** Executable to spawn: the runtime when one is declared. */
  command: string;
  /** Full argument vector after the command. */
  args: string[];
  env: Record<string, string>;
  cwd?: string | undefined;
  languages: string[];
  /** Whether `command` is the adapter itself or its runtime. */
  via: 'program' | 'runtime';
}

const STRING_FIELDS = ['program', 'runtime', 'cwd'] as const;
const PLATFORM_KEYS = { win32: 'win', darwin: 'darwin', linux: 'linux' } as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readProgram(
  raw: Record<string, unknown>,
  type: string,
  where: string,
  issues: DebugAdapterIssue[],
): DebugAdapterProgram {
  const program: DebugAdapterProgram = {};
  for (const field of STRING_FIELDS) {
    const value = raw[field];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.trim() === '') {
      issues.push({
        code: 'invalid-field',
        message: `Debugger '${type}' ${where} field '${field}' must be a non-empty string`,
        type,
      });
      continue;
    }
    program[field] = value;
  }
  for (const field of ['runtimeArgs', 'args'] as const) {
    const value = raw[field];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
      issues.push({
        code: 'invalid-field',
        message: `Debugger '${type}' ${where} field '${field}' must be a list of strings`,
        type,
      });
      continue;
    }
    program[field] = [...value];
  }
  const env = raw.env;
  if (env !== undefined) {
    if (!isRecord(env) || Object.values(env).some((value) => typeof value !== 'string')) {
      issues.push({
        code: 'invalid-field',
        message: `Debugger '${type}' ${where} field 'env' must map names to strings`,
        type,
      });
    } else {
      program.env = { ...(env as Record<string, string>) };
    }
  }
  return program;
}

function readStringMap(
  raw: Record<string, unknown>,
  field: string,
  type: string,
  issues: DebugAdapterIssue[],
): Record<string, string> | undefined {
  const value = raw[field];
  if (value === undefined) return undefined;
  if (!isRecord(value) || Object.values(value).some((item) => typeof item !== 'string')) {
    issues.push({
      code: 'invalid-field',
      message: `Debugger '${type}' field '${field}' must map names to strings`,
      type,
    });
    return undefined;
  }
  return { ...(value as Record<string, string>) };
}

function invalidField(type: string, field: string, want: string): DebugAdapterIssue {
  return {
    code: 'invalid-field',
    message: `Debugger '${type}' field '${field}' must be ${want}`,
    type,
  };
}

function readLanguages(
  entry: Record<string, unknown>,
  type: string,
  issues: DebugAdapterIssue[],
): string[] | undefined {
  const languages = entry.languages;
  if (languages === undefined) return undefined;
  if (!Array.isArray(languages) || languages.some((item) => typeof item !== 'string')) {
    issues.push(invalidField(type, 'languages', 'a list of strings'));
    return undefined;
  }
  return [...languages];
}

function readInitialConfigurations(
  entry: Record<string, unknown>,
  type: string,
  issues: DebugAdapterIssue[],
): Record<string, unknown>[] | undefined {
  const initial = entry.initialConfigurations;
  if (initial === undefined) return undefined;
  if (!Array.isArray(initial) || initial.some((item) => !isRecord(item))) {
    issues.push(invalidField(type, 'initialConfigurations', 'a list of objects'));
    return undefined;
  }
  return initial.map((item) => ({ ...item }));
}

function readSnippets(
  entry: Record<string, unknown>,
  type: string,
  issues: DebugAdapterIssue[],
): DebugConfigurationSnippet[] | undefined {
  const snippets = entry.configurationSnippets;
  if (snippets === undefined) return undefined;
  if (!Array.isArray(snippets)) {
    issues.push(invalidField(type, 'configurationSnippets', 'a list'));
    return undefined;
  }
  const kept: DebugConfigurationSnippet[] = [];
  for (const snippet of snippets) {
    if (
      !isRecord(snippet) ||
      typeof snippet.label !== 'string' ||
      snippet.label.trim() === '' ||
      !isRecord(snippet.body)
    ) {
      issues.push({
        code: 'invalid-field',
        message: `Debugger '${type}' has a configuration snippet without a label and body`,
        type,
      });
      continue;
    }
    kept.push({
      label: snippet.label,
      ...(typeof snippet.description === 'string' ? { description: snippet.description } : {}),
      body: { ...snippet.body },
    });
  }
  return kept;
}

function readPlatformOverrides(
  entry: Record<string, unknown>,
  contribution: DebuggerContribution,
  issues: DebugAdapterIssue[],
): void {
  for (const key of ['win', 'darwin', 'linux'] as const) {
    const override = entry[key];
    if (override === undefined) continue;
    if (!isRecord(override)) {
      issues.push({
        code: 'invalid-field',
        message: `Debugger '${contribution.type}' platform block '${key}' must be an object`,
        type: contribution.type,
      });
      continue;
    }
    contribution[key] = readProgram(override, contribution.type, `'${key}'`, issues);
  }
}

/**
 * Parse a raw `contributes.debuggers` value (a list, or an object
 * wrapping one under `debuggers`). Valid contributions are kept in
 * declaration order; invalid ones are dropped with named issues.
 */
export function parseDebuggerContributions(raw: unknown): {
  contributions: DebuggerContribution[];
  issues: DebugAdapterIssue[];
} {
  const issues: DebugAdapterIssue[] = [];
  const list = isRecord(raw) && Array.isArray(raw.debuggers) ? raw.debuggers : raw;
  if (!Array.isArray(list)) {
    return {
      contributions: [],
      issues: [{ code: 'not-a-list', message: 'Debuggers contribution is not a list' }],
    };
  }
  const contributions: DebuggerContribution[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!isRecord(entry)) {
      issues.push({ code: 'not-an-object', message: 'Debugger contribution is not an object' });
      continue;
    }
    const type = typeof entry.type === 'string' ? entry.type.trim() : '';
    if (type === '') {
      issues.push({ code: 'missing-type', message: 'Debugger contribution has no type' });
      continue;
    }
    const label = typeof entry.label === 'string' ? entry.label.trim() : '';
    if (label === '') {
      issues.push({
        code: 'missing-label',
        message: `Debugger '${type}' has no label`,
        type,
      });
      continue;
    }
    if (seen.has(type)) {
      issues.push({
        code: 'duplicate-type',
        message: `Debugger type '${type}' is contributed more than once`,
        type,
      });
      continue;
    }
    seen.add(type);
    const contribution: DebuggerContribution = {
      type,
      label,
      ...readProgram(entry, type, 'base', issues),
    };
    const languages = readLanguages(entry, type, issues);
    if (languages !== undefined) contribution.languages = languages;
    readPlatformOverrides(entry, contribution, issues);
    const variables = readStringMap(entry, 'variables', type, issues);
    if (variables !== undefined) contribution.variables = variables;
    const initial = readInitialConfigurations(entry, type, issues);
    if (initial !== undefined) contribution.initialConfigurations = initial;
    const snippets = readSnippets(entry, type, issues);
    if (snippets !== undefined) contribution.configurationSnippets = snippets;
    contributions.push(contribution);
  }
  return { contributions, issues };
}

const VARIABLE_PATTERN = /\$\{([A-Za-z][A-Za-z0-9_.-]*)\}/g;

function substitute(
  value: string,
  variables: Record<string, string>,
  type: string,
  issues: DebugAdapterIssue[],
): string {
  return value.replace(VARIABLE_PATTERN, (whole, name: string) => {
    const resolved = variables[name];
    if (resolved === undefined) {
      issues.push({
        code: 'unresolved-variable',
        message: `Debugger '${type}' references unresolved variable '\${${name}}'`,
        type,
      });
      return whole;
    }
    return resolved;
  });
}

/**
 * Resolve the adapter command for a launch configuration `type` on a
 * platform. The platform block merges field by field over the base
 * contribution (env merges key by key); `${variable}` placeholders in
 * program/runtime/args/env/cwd resolve from the contribution's own
 * `variables` defaults overridden by the caller's map. Any issue
 * means no descriptor — the caller must not spawn a guess.
 */
export function resolveDebugAdapter(
  contributions: DebuggerContribution[],
  type: string,
  platform: DebugPlatform,
  variables: Record<string, string> = {},
): { adapter?: ResolvedDebugAdapter | undefined; issues: DebugAdapterIssue[] } {
  const contribution = contributions.find((entry) => entry.type === type);
  if (contribution === undefined) {
    return {
      issues: [
        {
          code: 'unknown-type',
          message: `No debug adapter is contributed for type '${type}'`,
          type,
        },
      ],
    };
  }
  const override = contribution[PLATFORM_KEYS[platform]];
  const merged: DebugAdapterProgram = {
    ...contribution,
    ...override,
    env: { ...contribution.env, ...override?.env },
  };
  if (merged.program === undefined && merged.runtime === undefined) {
    return {
      issues: [
        {
          code: 'no-adapter-program',
          message: `Debugger '${type}' declares neither a program nor a runtime on ${platform}`,
          type,
        },
      ],
    };
  }
  const scope = { ...contribution.variables, ...variables };
  const issues: DebugAdapterIssue[] = [];
  const sub = (value: string) => substitute(value, scope, type, issues);
  const program = merged.program === undefined ? undefined : sub(merged.program);
  const runtime = merged.runtime === undefined ? undefined : sub(merged.runtime);
  const runtimeArgs = (merged.runtimeArgs ?? []).map(sub);
  const args = (merged.args ?? []).map(sub);
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(merged.env ?? {})) env[name] = sub(value);
  const cwd = merged.cwd === undefined ? undefined : sub(merged.cwd);
  if (issues.length > 0) return { issues };
  const via = runtime === undefined ? 'program' : 'runtime';
  return {
    adapter: {
      type,
      label: contribution.label,
      command: runtime ?? (program as string),
      args:
        runtime === undefined
          ? args
          : [...runtimeArgs, ...(program === undefined ? [] : [program]), ...args],
      env,
      ...(cwd === undefined ? {} : { cwd }),
      languages: [...(contribution.languages ?? [])],
      via,
    },
    issues,
  };
}

/** Debugger types offered for a language, label order. */
export function adapterTypesForLanguage(
  contributions: DebuggerContribution[],
  languageId: string,
): string[] {
  return contributions
    .filter((entry) => (entry.languages ?? []).includes(languageId))
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((entry) => entry.type);
}

export interface DebuggerPickerEntry {
  type: string;
  label: string;
  languages: string[];
  /** True when the contribution matches the editor's language. */
  matchesLanguage: boolean;
}

/**
 * Entries for the "select a debugger" picker: debuggers for the
 * current language first, then the rest, each group in label order.
 */
export function debuggerPickerEntries(
  contributions: DebuggerContribution[],
  languageId?: string,
): DebuggerPickerEntry[] {
  return contributions
    .map((entry) => ({
      type: entry.type,
      label: entry.label,
      languages: [...(entry.languages ?? [])],
      matchesLanguage: languageId !== undefined && (entry.languages ?? []).includes(languageId),
    }))
    .sort(
      (a, b) =>
        Number(b.matchesLanguage) - Number(a.matchesLanguage) || a.label.localeCompare(b.label),
    );
}

/**
 * Configurations to seed a new launch.json for a debugger: its
 * declared `initialConfigurations` (deep-copied, `type` filled in
 * when omitted), or one synthesized `{ type, request, name }` entry
 * when it declares none.
 */
export function initialLaunchConfigurations(
  contribution: DebuggerContribution,
  request: 'launch' | 'attach' = 'launch',
): Record<string, unknown>[] {
  const declared = contribution.initialConfigurations ?? [];
  if (declared.length === 0) {
    return [{ type: contribution.type, request, name: contribution.label }];
  }
  return declared.map((config) => ({
    type: contribution.type,
    request,
    ...structuredClone(config),
  }));
}

/** Configuration snippets a debugger contributes, in declared order. */
export function configurationSnippetsForType(
  contributions: DebuggerContribution[],
  type: string,
): DebugConfigurationSnippet[] {
  const contribution = contributions.find((entry) => entry.type === type);
  return (contribution?.configurationSnippets ?? []).map((snippet) => ({
    ...snippet,
    body: structuredClone(snippet.body),
  }));
}
