/**
 * Debug launch configurations (VS Code parity §12, PLAN 80): parse,
 * validate and resolve `.vscode/launch.json` — configurations,
 * compound configurations, preLaunchTask references and VS Code
 * variable substitution. Pure, shared client/server; actually
 * starting a debug adapter, the Run and Debug view and breakpoints
 * remain.
 *
 * Fail-closed with named issues: a configuration missing
 * name/type/request, a duplicate name, a compound pointing at an
 * unknown configuration, an attach config with no target, or an
 * unresolved `${...}` variable is reported, never silently dropped
 * or launched half-resolved.
 */

export interface LaunchConfiguration {
  name: string;
  type: string;
  request: 'launch' | 'attach';
  program?: string | undefined;
  args?: string[] | undefined;
  cwd?: string | undefined;
  env?: Record<string, string> | undefined;
  preLaunchTask?: string | undefined;
  postDebugTask?: string | undefined;
  /** Attach target: processId, port or url, depending on the adapter. */
  processId?: string | number | undefined;
  port?: number | undefined;
  url?: string | undefined;
  presentation?:
    | { group?: string | undefined; order?: number | undefined; hidden?: boolean | undefined }
    | undefined;
  [key: string]: unknown;
}

export interface LaunchCompound {
  name: string;
  configurations: string[];
  stopAll?: boolean | undefined;
  preLaunchTask?: string | undefined;
  presentation?:
    | { group?: string | undefined; order?: number | undefined; hidden?: boolean | undefined }
    | undefined;
}

export interface LaunchFile {
  version: string;
  configurations: LaunchConfiguration[];
  compounds: LaunchCompound[];
  inputs: Array<{ id: string; type: string; description?: string | undefined }>;
}

export interface LaunchIssue {
  code:
    | 'not-an-object'
    | 'missing-version'
    | 'missing-name'
    | 'missing-type'
    | 'invalid-request'
    | 'duplicate-name'
    | 'compound-unknown-configuration'
    | 'compound-empty'
    | 'attach-without-target'
    | 'unresolved-variable';
  message: string;
  /** Configuration/compound name the issue belongs to, when known. */
  name?: string | undefined;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

function parseConfigurations(
  raw: Record<string, unknown>,
  seen: Set<string>,
  issues: LaunchIssue[],
): LaunchConfiguration[] {
  const configurations: LaunchConfiguration[] = [];
  for (const entry of Array.isArray(raw.configurations) ? raw.configurations : []) {
    if (!isRecord(entry)) continue;
    const name = str(entry.name) ?? '';
    const request = entry.request;
    if (!name) {
      issues.push({ code: 'missing-name', message: 'configuration without a name' });
      continue;
    }
    if (seen.has(name)) {
      issues.push({
        code: 'duplicate-name',
        message: `duplicate configuration name "${name}"`,
        name,
      });
      continue;
    }
    seen.add(name);
    if (!str(entry.type)) {
      issues.push({ code: 'missing-type', message: `"${name}" has no debug "type"`, name });
    }
    if (request !== 'launch' && request !== 'attach') {
      issues.push({
        code: 'invalid-request',
        message: `"${name}" request must be "launch" or "attach"`,
        name,
      });
      continue;
    }
    const config = entry as LaunchConfiguration;
    if (
      request === 'attach' &&
      config.processId === undefined &&
      config.port === undefined &&
      !str(config.url)
    ) {
      issues.push({
        code: 'attach-without-target',
        message: `"${name}" attaches but names no processId, port or url`,
        name,
      });
    }
    configurations.push(config);
  }
  return configurations;
}

function parseCompounds(
  raw: Record<string, unknown>,
  configurations: LaunchConfiguration[],
  seen: Set<string>,
  issues: LaunchIssue[],
): LaunchCompound[] {
  const compounds: LaunchCompound[] = [];
  for (const entry of Array.isArray(raw.compounds) ? raw.compounds : []) {
    if (!isRecord(entry)) continue;
    const name = str(entry.name) ?? '';
    const members = (Array.isArray(entry.configurations) ? entry.configurations : [])
      .map((member) => str(member))
      .filter((member): member is string => member !== undefined);
    if (!name) {
      issues.push({ code: 'missing-name', message: 'compound without a name' });
      continue;
    }
    if (seen.has(name)) {
      issues.push({ code: 'duplicate-name', message: `duplicate name "${name}"`, name });
      continue;
    }
    seen.add(name);
    if (members.length === 0) {
      issues.push({
        code: 'compound-empty',
        message: `compound "${name}" lists no configurations`,
        name,
      });
    }
    for (const member of members) {
      if (!configurations.some((config) => config.name === member)) {
        issues.push({
          code: 'compound-unknown-configuration',
          message: `compound "${name}" references unknown configuration "${member}"`,
          name,
        });
      }
    }
    compounds.push({ ...(entry as unknown as LaunchCompound), name, configurations: members });
  }
  return compounds;
}

/** Parse an unknown launch.json payload into a normalised LaunchFile. */
export function parseLaunchFile(raw: unknown): { file: LaunchFile; issues: LaunchIssue[] } {
  if (!isRecord(raw)) {
    return {
      file: { version: '', configurations: [], compounds: [], inputs: [] },
      issues: [{ code: 'not-an-object', message: 'launch.json must be a JSON object' }],
    };
  }
  const issues: LaunchIssue[] = [];
  const version = str(raw.version) ?? '';
  if (!version) {
    issues.push({ code: 'missing-version', message: 'launch.json has no "version"' });
  }
  const seen = new Set<string>();
  const configurations = parseConfigurations(raw, seen, issues);
  const compounds = parseCompounds(raw, configurations, seen, issues);
  const inputs = (Array.isArray(raw.inputs) ? raw.inputs : [])
    .filter(isRecord)
    .map((input) => ({
      id: str(input.id) ?? '',
      type: str(input.type) ?? '',
      description: str(input.description),
    }))
    .filter((input) => input.id !== '');
  return { file: { version, configurations, compounds, inputs }, issues };
}

export interface LaunchVariables {
  workspaceFolder?: string | undefined;
  workspaceFolderBasename?: string | undefined;
  file?: string | undefined;
  fileBasename?: string | undefined;
  fileDirname?: string | undefined;
  fileExtname?: string | undefined;
  relativeFile?: string | undefined;
  cwd?: string | undefined;
  env?: Record<string, string> | undefined;
  config?: Record<string, string> | undefined;
  /** Answers for `${input:id}` prompts, keyed by input id. */
  input?: Record<string, string> | undefined;
}

const VARIABLE = /\$\{([^}]+)\}/g;

/**
 * Substitute VS Code variables in one string. Unknown/unanswered
 * variables stay in place and are named in `unresolved` — a launch
 * must refuse on those, not run with a literal `${file}` program.
 */
export function substituteLaunchVariables(
  value: string,
  variables: LaunchVariables,
): { value: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const substituted = value.replace(VARIABLE, (whole, rawName: string) => {
    const name = rawName.trim();
    const [scope, key] = name.includes(':')
      ? [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)]
      : [name, ''];
    let resolved: string | undefined;
    if (scope === 'env') resolved = variables.env?.[key];
    else if (scope === 'config') resolved = variables.config?.[key];
    else if (scope === 'input') resolved = variables.input?.[key];
    else {
      const table: Record<string, string | undefined> = {
        workspaceFolder: variables.workspaceFolder,
        workspaceFolderBasename: variables.workspaceFolderBasename,
        file: variables.file,
        fileBasename: variables.fileBasename,
        fileDirname: variables.fileDirname,
        fileExtname: variables.fileExtname,
        relativeFile: variables.relativeFile,
        cwd: variables.cwd,
        pathSeparator: '/',
      };
      resolved = table[scope];
    }
    if (resolved === undefined) {
      unresolved.push(name);
      return whole;
    }
    return resolved;
  });
  return { value: substituted, unresolved };
}

export interface ResolvedLaunch {
  name: string;
  kind: 'configuration' | 'compound';
  /** Configurations to start, in order (one for a plain config). */
  configurations: LaunchConfiguration[];
  /** preLaunchTasks to run first, compound task before member tasks. */
  preLaunchTasks: string[];
  stopAll: boolean;
  issues: LaunchIssue[];
}

/**
 * Resolve a picker selection (configuration or compound name) into
 * the configurations to start with variables substituted in
 * program/args/cwd/env. Unknown names and unresolved variables are
 * named issues and yield no configurations to start.
 */
export function resolveLaunch(
  file: LaunchFile,
  name: string,
  variables: LaunchVariables = {},
): ResolvedLaunch {
  const issues: LaunchIssue[] = [];
  const compound = file.compounds.find((entry) => entry.name === name);
  const single = file.configurations.find((entry) => entry.name === name);
  const members = compound
    ? compound.configurations
        .map((member) => file.configurations.find((config) => config.name === member))
        .filter((config): config is LaunchConfiguration => config !== undefined)
    : single
      ? [single]
      : [];
  if (!compound && !single) {
    issues.push({
      code: 'compound-unknown-configuration',
      message: `no launch configuration or compound named "${name}"`,
      name,
    });
    return {
      name,
      kind: 'configuration',
      configurations: [],
      preLaunchTasks: [],
      stopAll: false,
      issues,
    };
  }
  const substitute = (value: string | undefined, owner: string): string | undefined => {
    if (value === undefined) return undefined;
    const result = substituteLaunchVariables(value, variables);
    for (const variable of result.unresolved) {
      issues.push({
        code: 'unresolved-variable',
        message: `"${owner}" uses unresolved variable "\${${variable}}"`,
        name: owner,
      });
    }
    return result.value;
  };
  const configurations = members.map((config) => ({
    ...config,
    program: substitute(config.program, config.name),
    cwd: substitute(config.cwd, config.name),
    args: config.args?.map((arg) => substitute(arg, config.name) ?? arg),
    env: config.env
      ? Object.fromEntries(
          Object.entries(config.env).map(([key, value]) => [
            key,
            substitute(value, config.name) ?? value,
          ]),
        )
      : undefined,
  }));
  const preLaunchTasks = [
    ...(compound?.preLaunchTask ? [compound.preLaunchTask] : []),
    ...members
      .map((config) => config.preLaunchTask)
      .filter((task): task is string => task !== undefined && task !== ''),
  ];
  return {
    name,
    kind: compound ? 'compound' : 'configuration',
    configurations: issues.length > 0 ? [] : configurations,
    preLaunchTasks,
    stopAll: compound?.stopAll ?? false,
    issues,
  };
}

/** Picker order: presentation group/order, hidden entries excluded. */
export function launchPickerEntries(
  file: LaunchFile,
): Array<{ name: string; kind: 'configuration' | 'compound' }> {
  const entries = [
    ...file.configurations.map((config) => ({
      name: config.name,
      kind: 'configuration' as const,
      group: config.presentation?.group ?? '',
      order: config.presentation?.order ?? 0,
      hidden: config.presentation?.hidden ?? false,
    })),
    ...file.compounds.map((compound) => ({
      name: compound.name,
      kind: 'compound' as const,
      group: compound.presentation?.group ?? '',
      order: compound.presentation?.order ?? 0,
      hidden: compound.presentation?.hidden ?? false,
    })),
  ];
  return entries
    .filter((entry) => !entry.hidden)
    .sort(
      (a, b) => a.group.localeCompare(b.group) || a.order - b.order || a.name.localeCompare(b.name),
    )
    .map(({ name, kind }) => ({ name, kind }));
}
