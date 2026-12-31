/**
 * Debug adapter registry (VS Code parity §12, PLAN 45): the
 * `debuggers` contribution model behind launch/attach — each debug
 * `type` (from launch.json) resolves to exactly one adapter
 * transport: a spawned executable (optionally via a runtime such as
 * node), an already-listening adapter server (host/port, the remote
 * debugging case), or a named pipe. Platform overrides
 * (windows/osx/linux) layer over the base descriptor field by
 * field, as in VS Code's debugger contribution.
 *
 * Pure engine: spawning/connecting and the DAP wire remain. Every
 * problem is a named issue and resolution fails closed — an unknown
 * type, a descriptor with no transport or two transports, an
 * invalid port, or an unresolved `${variable}` in the spawn plan is
 * reported, never silently launched with a guessed command.
 */

export type DebugPlatform = 'windows' | 'osx' | 'linux';

/** Env values: a string sets the variable, null deletes it. */
export type AdapterEnv = Record<string, string | null>;

export interface DebugAdapterOverride {
  program?: string | undefined;
  runtime?: string | undefined;
  runtimeArgs?: string[] | undefined;
  args?: string[] | undefined;
  env?: AdapterEnv | undefined;
  cwd?: string | undefined;
  port?: number | undefined;
  host?: string | undefined;
  pipeName?: string | undefined;
}

export interface DebugAdapterDescriptor extends DebugAdapterOverride {
  /** Launch configuration `type` this adapter serves, e.g. 'node'. */
  type: string;
  label?: string | undefined;
  /** Languages this debugger is offered for. */
  languages?: string[] | undefined;
  /** Hidden debuggers resolve but are not offered in pickers. */
  hidden?: boolean | undefined;
  windows?: DebugAdapterOverride | undefined;
  osx?: DebugAdapterOverride | undefined;
  linux?: DebugAdapterOverride | undefined;
}

export interface DebugAdapterIssue {
  code:
    | 'missing-type'
    | 'duplicate-type'
    | 'no-transport'
    | 'conflicting-transports'
    | 'runtime-without-program'
    | 'invalid-port'
    | 'empty-pipe-name'
    | 'invalid-env-key'
    | 'unknown-type'
    | 'unresolved-variable';
  message: string;
  type?: string | undefined;
}

export type DebugAdapterPlan =
  | {
      kind: 'executable';
      type: string;
      command: string;
      args: string[];
      cwd?: string | undefined;
      env: Record<string, string>;
    }
  | { kind: 'server'; type: string; host: string; port: number }
  | { kind: 'pipe'; type: string; pipeName: string };

export type ResolveDebugAdapterResult =
  { ok: true; plan: DebugAdapterPlan } | { ok: false; issues: DebugAdapterIssue[] };

const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;
const VARIABLE = /\$\{([^}]+)\}/g;

function transportsOf(d: DebugAdapterOverride): string[] {
  const found: string[] = [];
  if (d.program) found.push('executable');
  if (d.port !== undefined) found.push('server');
  if (d.pipeName !== undefined) found.push('pipe');
  return found;
}

function validateOverride(
  d: DebugAdapterOverride,
  type: string,
  where: string,
  issues: DebugAdapterIssue[],
): void {
  // An override may set runtime alone; it inherits the base program.
  if (where === 'base' && d.runtime && !d.program) {
    issues.push({
      code: 'runtime-without-program',
      message: `Debug adapter ${type} (${where}) sets a runtime but no program`,
      type,
    });
  }
  if (d.port !== undefined && (!Number.isInteger(d.port) || d.port < 1 || d.port > 65535)) {
    issues.push({
      code: 'invalid-port',
      message: `Debug adapter ${type} (${where}) has invalid port ${d.port}`,
      type,
    });
  }
  if (d.pipeName !== undefined && !d.pipeName.trim()) {
    issues.push({
      code: 'empty-pipe-name',
      message: `Debug adapter ${type} (${where}) has an empty pipe name`,
      type,
    });
  }
  for (const key of Object.keys(d.env ?? {})) {
    if (!ENV_KEY.test(key)) {
      issues.push({
        code: 'invalid-env-key',
        message: `Debug adapter ${type} (${where}) has invalid env key ${key}`,
        type,
      });
    }
  }
}

/** Validate a debugger contribution set; every problem is named. */
export function validateDebugAdapters(
  descriptors: readonly DebugAdapterDescriptor[],
): DebugAdapterIssue[] {
  const issues: DebugAdapterIssue[] = [];
  const seen = new Set<string>();
  for (const d of descriptors) {
    if (!d.type?.trim()) {
      issues.push({ code: 'missing-type', message: 'Debug adapter has no type' });
      continue;
    }
    if (seen.has(d.type)) {
      issues.push({
        code: 'duplicate-type',
        message: `Duplicate debug adapter type: ${d.type}`,
        type: d.type,
      });
    }
    seen.add(d.type);
    const transports = transportsOf(d);
    if (transports.length === 0) {
      issues.push({
        code: 'no-transport',
        message: `Debug adapter ${d.type} declares no program, port or pipe`,
        type: d.type,
      });
    } else if (transports.length > 1) {
      issues.push({
        code: 'conflicting-transports',
        message: `Debug adapter ${d.type} declares multiple transports: ${transports.join(', ')}`,
        type: d.type,
      });
    }
    validateOverride(d, d.type, 'base', issues);
    for (const platform of ['windows', 'osx', 'linux'] as const) {
      const override = d[platform];
      if (override) validateOverride(override, d.type, platform, issues);
    }
  }
  return issues;
}

export function findDebugAdapter(
  descriptors: readonly DebugAdapterDescriptor[],
  type: string,
): DebugAdapterDescriptor | undefined {
  return descriptors.find((d) => d.type === type);
}

/** Debuggers offered in pickers: visible only, label order. */
export function visibleDebugAdapters(
  descriptors: readonly DebugAdapterDescriptor[],
): DebugAdapterDescriptor[] {
  return descriptors
    .filter((d) => !d.hidden)
    .sort((a, b) => (a.label ?? a.type).localeCompare(b.label ?? b.type));
}

/** Debugger types offered for a language, in contribution order. */
export function debugAdapterTypesForLanguage(
  descriptors: readonly DebugAdapterDescriptor[],
  language: string,
): string[] {
  return descriptors
    .filter((d) => !d.hidden && (d.languages ?? []).includes(language))
    .map((d) => d.type);
}

/** Layer a platform override over the base descriptor, field by field. */
export function effectiveAdapter(
  descriptor: DebugAdapterDescriptor,
  platform: DebugPlatform,
): DebugAdapterOverride & { type: string } {
  const override = descriptor[platform] ?? {};
  const merged: DebugAdapterOverride & { type: string } = {
    type: descriptor.type,
    program: override.program ?? descriptor.program,
    runtime: override.runtime ?? descriptor.runtime,
    runtimeArgs: override.runtimeArgs ?? descriptor.runtimeArgs,
    args: override.args ?? descriptor.args,
    cwd: override.cwd ?? descriptor.cwd,
    port: override.port ?? descriptor.port,
    host: override.host ?? descriptor.host,
    pipeName: override.pipeName ?? descriptor.pipeName,
  };
  const env: AdapterEnv = { ...(descriptor.env ?? {}), ...(override.env ?? {}) };
  if (Object.keys(env).length > 0) merged.env = env;
  return merged;
}

function substitute(
  value: string,
  variables: Record<string, string>,
  type: string,
  issues: DebugAdapterIssue[],
): string {
  return value.replace(VARIABLE, (whole, name: string) => {
    const resolved = variables[name];
    if (resolved === undefined) {
      issues.push({
        code: 'unresolved-variable',
        message: `Debug adapter ${type} references unresolved variable \${${name}}`,
        type,
      });
      return whole;
    }
    return resolved;
  });
}

/**
 * Resolve a launch `type` to the plan that starts/connects its
 * adapter on this platform. `${variable}` references in the spawn
 * plan substitute from `variables`; an unknown variable refuses.
 */
export function resolveDebugAdapter(
  descriptors: readonly DebugAdapterDescriptor[],
  type: string,
  platform: DebugPlatform,
  variables: Record<string, string> = {},
): ResolveDebugAdapterResult {
  const descriptor = findDebugAdapter(descriptors, type);
  if (!descriptor) {
    return {
      ok: false,
      issues: [
        { code: 'unknown-type', message: `No debug adapter registered for type: ${type}`, type },
      ],
    };
  }
  const issues = validateDebugAdapters([descriptor]);
  if (issues.length > 0) return { ok: false, issues };

  const effective = effectiveAdapter(descriptor, platform);
  const transports = transportsOf(effective);
  if (transports.length !== 1) {
    return {
      ok: false,
      issues: [
        {
          code: transports.length === 0 ? 'no-transport' : 'conflicting-transports',
          message: `Debug adapter ${type} on ${platform} has ${transports.length} transports`,
          type,
        },
      ],
    };
  }

  const subIssues: DebugAdapterIssue[] = [];
  const sub = (value: string) => substitute(value, variables, type, subIssues);

  if (effective.port !== undefined) {
    const host = sub(effective.host ?? '127.0.0.1');
    if (subIssues.length > 0) return { ok: false, issues: subIssues };
    return { ok: true, plan: { kind: 'server', type, host, port: effective.port } };
  }
  if (effective.pipeName !== undefined) {
    const pipeName = sub(effective.pipeName);
    if (subIssues.length > 0) return { ok: false, issues: subIssues };
    return { ok: true, plan: { kind: 'pipe', type, pipeName } };
  }

  const program = sub(effective.program ?? '');
  const runtime = effective.runtime ? sub(effective.runtime) : undefined;
  const runtimeArgs = (effective.runtimeArgs ?? []).map(sub);
  const args = (effective.args ?? []).map(sub);
  const cwd = effective.cwd ? sub(effective.cwd) : undefined;
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(effective.env ?? {})) {
    if (value !== null) env[key] = sub(value);
  }
  if (subIssues.length > 0) return { ok: false, issues: subIssues };

  return {
    ok: true,
    plan: {
      kind: 'executable',
      type,
      command: runtime ?? program,
      args: runtime ? [...runtimeArgs, program, ...args] : args,
      ...(cwd !== undefined ? { cwd } : {}),
      env,
    },
  };
}
