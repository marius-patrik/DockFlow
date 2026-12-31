/**
 * VS Code extension commands (parity §14/§18, PLAN row 49): the
 * `contributes.commands` declarations plus the `vscode.commands`
 * API surface — registerCommand / registerTextEditorCommand,
 * executeCommand, getCommands, the built-in `setContext`, and
 * `command:` URIs — as a pure planning engine. Nothing here runs
 * extension code; a plan says exactly what a host would dispatch,
 * activate first, or refuse, and why.
 *
 * Fail-closed with named issues/refusals: a malformed declaration,
 * a duplicate command id, a second registration of a live id
 * (VS Code throws "command 'x' already exists"), disposing an
 * unknown registration, executing an unknown command, a text
 * editor command with no active editor, and non-JSON arguments
 * are all reported by name, never silently dropped or dispatched
 * half-formed. Enablement is UI state only: like VS Code,
 * executeCommand does not honour it, so the plan reports
 * `enablementSatisfied` instead of refusing.
 */

import { whenClauseMatches } from './keybinding-when/evaluate-when-clause';
import { parseWhenClause } from './keybinding-when/parse-when-clause';
import type { ContextKeys } from './keybinding-when/when-clause-types';

export const MAX_DECLARED_COMMANDS = 10_000;
export const MAX_COMMAND_ARGS_DEPTH = 32;

const COMMAND_ID_PATTERN = /^_?[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*$/;

export type CommandIssueCode =
  | 'invalid-extension-id'
  | 'invalid-command-id'
  | 'missing-command-title'
  | 'invalid-command-category'
  | 'invalid-command-icon'
  | 'invalid-command-enablement'
  | 'duplicate-command-id'
  | 'too-many-commands';

export interface CommandIssue {
  code: CommandIssueCode;
  extensionId: string;
  commandId?: string | undefined;
  message: string;
}

export type CommandIcon =
  { kind: 'codicon'; name: string } | { kind: 'path'; light: string; dark: string };

export interface DeclaredCommand {
  id: string;
  extensionId: string;
  title: string;
  shortTitle?: string | undefined;
  category?: string | undefined;
  icon?: CommandIcon | undefined;
  /** Raw enablement when-clause, validated at parse time. */
  enablement?: string | undefined;
  /** Ids starting with `_` are internal (getCommands filter). */
  internal: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export function isValidCommandId(id: unknown): id is string {
  return typeof id === 'string' && id.length <= 300 && COMMAND_ID_PATTERN.test(id);
}

function parseIcon(raw: unknown): CommandIcon | undefined | 'invalid' {
  if (raw === undefined) return undefined;
  if (typeof raw === 'string') {
    const codicon = /^\$\(([A-Za-z0-9-]+)\)$/.exec(raw.trim());
    if (codicon?.[1]) return { kind: 'codicon', name: codicon[1] };
    const path = nonEmptyString(raw);
    return path ? { kind: 'path', light: path, dark: path } : 'invalid';
  }
  if (isRecord(raw)) {
    const light = nonEmptyString(raw.light);
    const dark = nonEmptyString(raw.dark);
    if (light && dark) return { kind: 'path', light, dark };
  }
  return 'invalid';
}

function parseOneCommand(
  extensionId: string,
  raw: unknown,
): { command: DeclaredCommand } | { issue: CommandIssue } {
  const issue = (code: CommandIssueCode, commandId: string | undefined, message: string) => ({
    issue: { code, extensionId, commandId, message } as CommandIssue,
  });
  if (!isRecord(raw) || !isValidCommandId(raw.command)) {
    return issue(
      'invalid-command-id',
      isRecord(raw) ? String(raw.command ?? '') : undefined,
      `Command id must be dot-separated segments without spaces, got ${JSON.stringify(isRecord(raw) ? raw.command : raw)}`,
    );
  }
  const id = raw.command;
  const title = nonEmptyString(raw.title);
  if (!title) return issue('missing-command-title', id, `Command ${id} needs a non-empty title`);
  if (raw.category !== undefined && !nonEmptyString(raw.category)) {
    return issue(
      'invalid-command-category',
      id,
      `Command ${id} category must be a non-empty string when present`,
    );
  }
  const icon = parseIcon(raw.icon);
  if (icon === 'invalid') {
    return issue(
      'invalid-command-icon',
      id,
      `Command ${id} icon must be a path, a $(codicon), or { light, dark } paths`,
    );
  }
  let enablement: string | undefined;
  if (raw.enablement !== undefined) {
    const candidate = nonEmptyString(raw.enablement);
    const parsed = candidate ? parseWhenClause(candidate) : undefined;
    if (!candidate || !parsed?.ok) {
      return issue(
        'invalid-command-enablement',
        id,
        `Command ${id} enablement is not a valid when clause${parsed && !parsed.ok ? `: ${parsed.error}` : ''}`,
      );
    }
    enablement = candidate;
  }
  return {
    command: {
      id,
      extensionId,
      title,
      shortTitle: nonEmptyString(raw.shortTitle),
      category: nonEmptyString(raw.category),
      icon,
      enablement,
      internal: id.startsWith('_'),
    },
  };
}

/**
 * Parse every extension's raw `contributes.commands` array.
 * First declaration of an id wins; later duplicates (same or
 * another extension) are named issues, matching VS Code refusing
 * to register a command id twice.
 */
export function parseCommandContributions(
  extensions: readonly { extensionId: unknown; commands?: unknown }[],
): { commands: DeclaredCommand[]; issues: CommandIssue[] } {
  const commands: DeclaredCommand[] = [];
  const issues: CommandIssue[] = [];
  const seen = new Map<string, string>();
  for (const extension of extensions) {
    const extensionId = nonEmptyString(extension.extensionId);
    if (!extensionId) {
      issues.push({
        code: 'invalid-extension-id',
        extensionId: String(extension.extensionId ?? ''),
        message: 'Extension contributing commands needs a non-empty id',
      });
      continue;
    }
    const rawList = Array.isArray(extension.commands) ? extension.commands : [];
    for (const raw of rawList) {
      if (commands.length >= MAX_DECLARED_COMMANDS) {
        issues.push({
          code: 'too-many-commands',
          extensionId,
          message: `More than ${MAX_DECLARED_COMMANDS} declared commands; remainder refused`,
        });
        return { commands, issues };
      }
      const parsed = parseOneCommand(extensionId, raw);
      if ('issue' in parsed) {
        issues.push(parsed.issue);
        continue;
      }
      const owner = seen.get(parsed.command.id);
      if (owner !== undefined) {
        issues.push({
          code: 'duplicate-command-id',
          extensionId,
          commandId: parsed.command.id,
          message: `Command ${parsed.command.id} already declared by ${owner}; first declaration wins`,
        });
        continue;
      }
      seen.set(parsed.command.id, extensionId);
      commands.push(parsed.command);
    }
  }
  return { commands, issues };
}

export type CommandHandlerKind = 'command' | 'textEditor';

export interface RegisteredCommand {
  id: string;
  extensionId: string;
  handlerKind: CommandHandlerKind;
}

export type CommandOperation =
  | {
      type: 'register';
      extensionId: string;
      commandId: string;
      handlerKind?: CommandHandlerKind | undefined;
    }
  | { type: 'dispose'; extensionId: string; commandId: string };

export type CommandRefusalCode =
  | 'invalid-command-id'
  | 'duplicate-registration'
  | 'unknown-registration'
  | 'not-registration-owner'
  | 'unknown-command'
  | 'no-active-editor'
  | 'invalid-arguments'
  | 'invalid-set-context';

export interface CommandRefusal {
  code: CommandRefusalCode;
  commandId: string;
  message: string;
}

/**
 * Apply register/dispose operations in order, as a host would.
 * Registering an undeclared id is legal (API-only and internal
 * commands); registering a live id again is refused, and only
 * the owning extension's disposable removes a registration.
 */
export function applyCommandRegistrations(operations: readonly CommandOperation[]): {
  registered: RegisteredCommand[];
  refusals: CommandRefusal[];
} {
  const live = new Map<string, RegisteredCommand>();
  const refusals: CommandRefusal[] = [];
  for (const operation of operations) {
    const { commandId, extensionId } = operation;
    if (!isValidCommandId(commandId)) {
      refusals.push({
        code: 'invalid-command-id',
        commandId: String(commandId ?? ''),
        message: `Cannot ${operation.type} malformed command id ${JSON.stringify(commandId)}`,
      });
      continue;
    }
    if (operation.type === 'register') {
      const existing = live.get(commandId);
      if (existing) {
        refusals.push({
          code: 'duplicate-registration',
          commandId,
          message: `Command ${commandId} already exists (registered by ${existing.extensionId})`,
        });
        continue;
      }
      live.set(commandId, {
        id: commandId,
        extensionId,
        handlerKind: operation.handlerKind ?? 'command',
      });
    } else {
      const existing = live.get(commandId);
      if (!existing) {
        refusals.push({
          code: 'unknown-registration',
          commandId,
          message: `No live registration for ${commandId} to dispose`,
        });
      } else if (existing.extensionId !== extensionId) {
        refusals.push({
          code: 'not-registration-owner',
          commandId,
          message: `Command ${commandId} is registered by ${existing.extensionId}; ${extensionId} cannot dispose it`,
        });
      } else {
        live.delete(commandId);
      }
    }
  }
  return { registered: [...live.values()], refusals };
}

/** First non-JSON path in `value`, or undefined when it round-trips. */
export function findNonJsonPath(value: unknown, path = '$', depth = 0): string | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? undefined : path;
  if (typeof value !== 'object') return path;
  if (depth >= MAX_COMMAND_ARGS_DEPTH) return path;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const bad = findNonJsonPath(value[index], `${path}[${index}]`, depth + 1);
      if (bad) return bad;
    }
    return undefined;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return path;
  for (const [key, entry] of Object.entries(value)) {
    const bad = findNonJsonPath(entry, `${path}.${key}`, depth + 1);
    if (bad) return bad;
  }
  return undefined;
}

export type CommandExecutionPlan =
  | {
      kind: 'dispatch';
      commandId: string;
      extensionId: string;
      handlerKind: CommandHandlerKind;
      args: unknown[];
      enablementSatisfied: boolean;
    }
  | {
      kind: 'activate-then-dispatch';
      commandId: string;
      extensionId: string;
      activationEvent: string;
      args: unknown[];
      enablementSatisfied: boolean;
    }
  | { kind: 'set-context'; key: string; value: unknown }
  | { kind: 'refused'; refusal: CommandRefusal };

/**
 * Plan one executeCommand call. A declared-but-unregistered
 * command activates its extension (`onCommand:<id>`) first, as
 * VS Code does; `setContext` is the built-in every extension may
 * call. Arguments must survive JSON, since they cross the
 * extension-host boundary.
 */
export function planCommandExecution(input: {
  declared: readonly DeclaredCommand[];
  registered: readonly RegisteredCommand[];
  commandId: string;
  args?: readonly unknown[] | undefined;
  context?: ContextKeys | undefined;
  hasActiveEditor?: boolean | undefined;
}): CommandExecutionPlan {
  const { commandId } = input;
  const args = [...(input.args ?? [])];
  const refused = (code: CommandRefusalCode, message: string): CommandExecutionPlan => ({
    kind: 'refused',
    refusal: { code, commandId: String(commandId ?? ''), message },
  });
  if (!isValidCommandId(commandId)) {
    return refused('invalid-command-id', `Malformed command id ${JSON.stringify(commandId)}`);
  }
  const badPath = findNonJsonPath(args);
  if (badPath) {
    return refused(
      'invalid-arguments',
      `Command ${commandId} argument at ${badPath} is not JSON-serializable`,
    );
  }
  if (commandId === 'setContext') {
    const [key, value] = args;
    if (typeof key !== 'string' || key.trim() === '' || args.length !== 2) {
      return refused(
        'invalid-set-context',
        'setContext needs exactly a non-empty string key and a value',
      );
    }
    return { kind: 'set-context', key, value };
  }
  const declaration = input.declared.find((command) => command.id === commandId);
  const enablementSatisfied = declaration
    ? whenClauseMatches(declaration.enablement, input.context ?? {})
    : true;
  const registration = input.registered.find((command) => command.id === commandId);
  if (!registration) {
    if (!declaration) {
      return refused('unknown-command', `Command ${commandId} is neither declared nor registered`);
    }
    return {
      kind: 'activate-then-dispatch',
      commandId,
      extensionId: declaration.extensionId,
      activationEvent: `onCommand:${commandId}`,
      args,
      enablementSatisfied,
    };
  }
  if (registration.handlerKind === 'textEditor' && !input.hasActiveEditor) {
    return refused(
      'no-active-editor',
      `Command ${commandId} is a text editor command and no editor is active`,
    );
  }
  return {
    kind: 'dispatch',
    commandId,
    extensionId: registration.extensionId,
    handlerKind: registration.handlerKind,
    args,
    enablementSatisfied,
  };
}

export interface CommandListEntry {
  id: string;
  source: 'declared' | 'registered' | 'both';
  internal: boolean;
}

/** getCommands(filterInternal): every known id, internal `_` ids optional. */
export function listCommands(input: {
  declared: readonly DeclaredCommand[];
  registered: readonly RegisteredCommand[];
  filterInternal?: boolean | undefined;
}): CommandListEntry[] {
  const entries = new Map<string, CommandListEntry>();
  for (const command of input.declared) {
    entries.set(command.id, { id: command.id, source: 'declared', internal: command.internal });
  }
  for (const command of input.registered) {
    const existing = entries.get(command.id);
    entries.set(command.id, {
      id: command.id,
      source: existing ? 'both' : 'registered',
      internal: command.id.startsWith('_'),
    });
  }
  return [...entries.values()]
    .filter((entry) => !input.filterInternal || !entry.internal)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export interface CommandPaletteEntry {
  id: string;
  extensionId: string;
  /** `Category: Title`, or the bare title without a category. */
  label: string;
  enabled: boolean;
  icon?: string | undefined;
}

/**
 * Command-palette projection of the declared commands: internal
 * commands never appear, enablement resolves against the context
 * (disabled entries stay visible, greyed, as in VS Code), and a
 * themed icon resolves to the active theme kind's path.
 */
export function commandPaletteEntries(input: {
  declared: readonly DeclaredCommand[];
  context?: ContextKeys | undefined;
  themeKind?: 'light' | 'dark' | undefined;
}): CommandPaletteEntry[] {
  const themeKind = input.themeKind ?? 'dark';
  return input.declared
    .filter((command) => !command.internal)
    .map((command) => ({
      id: command.id,
      extensionId: command.extensionId,
      label: command.category ? `${command.category}: ${command.title}` : command.title,
      enabled: whenClauseMatches(command.enablement, input.context ?? {}),
      icon:
        command.icon === undefined
          ? undefined
          : command.icon.kind === 'codicon'
            ? `$(${command.icon.name})`
            : command.icon[themeKind],
    }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}

/**
 * Parse a `command:` URI (markdown command links): the id, then
 * an optional `?` plus a URI-encoded JSON array of arguments.
 */
export function parseCommandUri(
  uri: string,
): { commandId: string; args: unknown[] } | { refusal: CommandRefusal } {
  const refuse = (message: string): { refusal: CommandRefusal } => ({
    refusal: { code: 'invalid-arguments', commandId: '', message },
  });
  if (!uri.startsWith('command:')) return refuse(`Not a command URI: ${JSON.stringify(uri)}`);
  const rest = uri.slice('command:'.length);
  const queryAt = rest.indexOf('?');
  const commandId = queryAt === -1 ? rest : rest.slice(0, queryAt);
  if (!isValidCommandId(commandId)) {
    return {
      refusal: {
        code: 'invalid-command-id',
        commandId,
        message: `Malformed command id in URI ${JSON.stringify(uri)}`,
      },
    };
  }
  if (queryAt === -1) return { commandId, args: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeURIComponent(rest.slice(queryAt + 1))) as unknown;
  } catch {
    return refuse(`Command URI arguments are not URI-encoded JSON: ${JSON.stringify(uri)}`);
  }
  if (!Array.isArray(parsed)) {
    return refuse(`Command URI arguments must be a JSON array: ${JSON.stringify(uri)}`);
  }
  return { commandId, args: parsed };
}

/** Serialise a command invocation as a `command:` URI. */
export function serializeCommandUri(commandId: string, args: readonly unknown[] = []): string {
  if (!isValidCommandId(commandId)) {
    throw new Error(`Cannot serialise malformed command id ${JSON.stringify(commandId)}`);
  }
  const badPath = findNonJsonPath([...args]);
  if (badPath) {
    throw new Error(`Command ${commandId} argument at ${badPath} is not JSON-serializable`);
  }
  return args.length === 0
    ? `command:${commandId}`
    : `command:${commandId}?${encodeURIComponent(JSON.stringify(args))}`;
}

/** One-call surface for the auto-MCP projection: parse, register, plan. */
export function planExtensionCommands(input: {
  extensions: readonly { extensionId: unknown; commands?: unknown }[];
  operations?: readonly CommandOperation[] | undefined;
  execute?: { commandId: string; args?: readonly unknown[] | undefined } | undefined;
  context?: ContextKeys | undefined;
  hasActiveEditor?: boolean | undefined;
  themeKind?: 'light' | 'dark' | undefined;
  filterInternal?: boolean | undefined;
}): {
  declared: DeclaredCommand[];
  issues: CommandIssue[];
  registered: RegisteredCommand[];
  refusals: CommandRefusal[];
  palette: CommandPaletteEntry[];
  commandIds: CommandListEntry[];
  execution?: CommandExecutionPlan | undefined;
} {
  const { commands: declared, issues } = parseCommandContributions(input.extensions);
  const { registered, refusals } = applyCommandRegistrations(input.operations ?? []);
  return {
    declared,
    issues,
    registered,
    refusals,
    palette: commandPaletteEntries({
      declared,
      context: input.context,
      themeKind: input.themeKind,
    }),
    commandIds: listCommands({ declared, registered, filterInternal: input.filterInternal }),
    execution: input.execute
      ? planCommandExecution({
          declared,
          registered,
          commandId: input.execute.commandId,
          args: input.execute.args,
          context: input.context,
          hasActiveEditor: input.hasActiveEditor,
        })
      : undefined,
  };
}
