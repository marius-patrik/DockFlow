/**
 * Debug commands (VS Code parity §12, PLAN row 45): the catalogue,
 * enablement and dispatch plans behind the Run and Debug commands —
 * `workbench.view.debug`, `workbench.action.debug.start/stop/
 * continue/stepOver/stepInto/stepOut` and their stock companions —
 * which `vscode-command-aliases.ts` deliberately leaves unaliased
 * until a debug-adapter surface exists to dispatch to.
 *
 * Covered here, all pure and fail-closed with named issues:
 * - the stock command catalogue with titles, categories, default
 *   keybindings (Windows/Linux + macOS) and VS Code when-clauses
 *   (`debugState` is `inactive` / `running` / `stopped`, where
 *   `stopped` means paused at a breakpoint or step);
 * - enablement evaluation against a session context (phase, launch
 *   config presence, adapter capabilities), every refusal named —
 *   a command is never enabled on a guess;
 * - dispatch plans: DAP request plans (`continue`, `next`, `stepIn`,
 *   `stepOut`, `pause`, `disconnect`/`terminate`, `restart`) with
 *   validated arguments, launch plans (debug vs run-without-
 *   debugging), and workbench plans (open view, toggle breakpoint,
 *   open launch.json) for the surface to execute;
 * - keybinding normalisation and resolution, including the F5
 *   start-vs-continue disambiguation by session phase and named
 *   conflicts when two enabled commands claim one key.
 *
 * Registering these with the command palette / keymap and sending
 * the planned DAP requests over the adapter transport remain; no
 * handler is faked here.
 */

export type DebugSessionPhase = 'inactive' | 'starting' | 'running' | 'paused' | 'stopping';

/** VS Code's `debugState` context values. */
export type VsCodeDebugState = 'inactive' | 'running' | 'stopped';

export function vsCodeDebugState(phase: DebugSessionPhase): VsCodeDebugState {
  if (phase === 'paused') return 'stopped';
  if (phase === 'inactive') return 'inactive';
  return 'running';
}

export interface DebugCommandContext {
  phase: DebugSessionPhase;
  /** A launch configuration is selected / launch.json exists. */
  hasLaunchConfig?: boolean | undefined;
  /** Adapter capability `supportsRestartRequest`. */
  supportsRestartRequest?: boolean | undefined;
  /** Adapter capability `supportsTerminateRequest`. */
  supportsTerminateRequest?: boolean | undefined;
  /** Adapter capability `supportsStepBack`. */
  supportsStepBack?: boolean | undefined;
  /** An editor with a debuggable file is focused (breakpoint keys). */
  editorFocused?: boolean | undefined;
}

export type DebugCommandKind = 'workbench' | 'launch' | 'dap';

export interface DebugCommandDef {
  id: string;
  title: string;
  category: 'Debug' | 'View';
  kind: DebugCommandKind;
  /** Stock Windows/Linux keybinding, when VS Code binds one. */
  keybinding?: string | undefined;
  /** Stock macOS keybinding when it differs. */
  macKeybinding?: string | undefined;
  /** VS Code when-clause for the keybinding / menu visibility. */
  when: string;
  /** DAP request this command plans, for `kind: 'dap'`. */
  dapRequest?: string | undefined;
}

export const DEBUG_COMMANDS: readonly DebugCommandDef[] = [
  {
    id: 'workbench.view.debug',
    title: 'Show Run and Debug',
    category: 'View',
    kind: 'workbench',
    keybinding: 'ctrl+shift+d',
    macKeybinding: 'cmd+shift+d',
    when: 'true',
  },
  {
    id: 'workbench.action.debug.start',
    title: 'Start Debugging',
    category: 'Debug',
    kind: 'launch',
    keybinding: 'f5',
    when: "debugState == 'inactive'",
  },
  {
    id: 'workbench.action.debug.run',
    title: 'Run Without Debugging',
    category: 'Debug',
    kind: 'launch',
    keybinding: 'ctrl+f5',
    when: "debugState == 'inactive'",
  },
  {
    id: 'workbench.action.debug.selectAndStart',
    title: 'Select and Start Debugging',
    category: 'Debug',
    kind: 'launch',
    when: "debugState == 'inactive'",
  },
  {
    id: 'workbench.action.debug.configure',
    title: 'Open launch.json',
    category: 'Debug',
    kind: 'workbench',
    when: 'true',
  },
  {
    id: 'workbench.action.debug.continue',
    title: 'Continue',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'f5',
    when: "inDebugMode && debugState == 'stopped'",
    dapRequest: 'continue',
  },
  {
    id: 'workbench.action.debug.pause',
    title: 'Pause',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'f6',
    when: "inDebugMode && debugState == 'running'",
    dapRequest: 'pause',
  },
  {
    id: 'workbench.action.debug.stepOver',
    title: 'Step Over',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'f10',
    when: "inDebugMode && debugState == 'stopped'",
    dapRequest: 'next',
  },
  {
    id: 'workbench.action.debug.stepInto',
    title: 'Step Into',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'f11',
    when: "inDebugMode && debugState == 'stopped'",
    dapRequest: 'stepIn',
  },
  {
    id: 'workbench.action.debug.stepOut',
    title: 'Step Out',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'shift+f11',
    when: "inDebugMode && debugState == 'stopped'",
    dapRequest: 'stepOut',
  },
  {
    id: 'workbench.action.debug.stepBack',
    title: 'Step Back',
    category: 'Debug',
    kind: 'dap',
    when: "inDebugMode && debugState == 'stopped' && debugConfigurationType != ''",
    dapRequest: 'stepBack',
  },
  {
    id: 'workbench.action.debug.reverseContinue',
    title: 'Reverse Continue',
    category: 'Debug',
    kind: 'dap',
    when: "inDebugMode && debugState == 'stopped'",
    dapRequest: 'reverseContinue',
  },
  {
    id: 'workbench.action.debug.restart',
    title: 'Restart',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'ctrl+shift+f5',
    macKeybinding: 'cmd+shift+f5',
    when: 'inDebugMode',
    dapRequest: 'restart',
  },
  {
    id: 'workbench.action.debug.stop',
    title: 'Stop',
    category: 'Debug',
    kind: 'dap',
    keybinding: 'shift+f5',
    when: 'inDebugMode',
    dapRequest: 'disconnect',
  },
  {
    id: 'editor.debug.action.toggleBreakpoint',
    title: 'Toggle Breakpoint',
    category: 'Debug',
    kind: 'workbench',
    keybinding: 'f9',
    when: 'editorTextFocus',
  },
  {
    id: 'editor.debug.action.conditionalBreakpoint',
    title: 'Add Conditional Breakpoint…',
    category: 'Debug',
    kind: 'workbench',
    when: 'editorTextFocus',
  },
  {
    id: 'editor.debug.action.logPoint',
    title: 'Add Logpoint…',
    category: 'Debug',
    kind: 'workbench',
    when: 'editorTextFocus',
  },
];

export interface DebugCommandIssue {
  code:
    | 'unknown-command'
    | 'session-not-inactive'
    | 'no-launch-config'
    | 'session-not-paused'
    | 'session-not-running'
    | 'no-active-session'
    | 'step-back-unsupported'
    | 'editor-not-focused'
    | 'missing-thread-id'
    | 'invalid-granularity'
    | 'keybinding-conflict'
    | 'unbound-key';
  message: string;
}

const BY_ID = new Map(DEBUG_COMMANDS.map((command) => [command.id, command]));

export function debugCommandById(id: string): DebugCommandDef | undefined {
  return BY_ID.get(id);
}

export interface DebugCommandAvailability {
  command: DebugCommandDef;
  enabled: boolean;
  /** Named refusals; empty exactly when `enabled`. */
  issues: DebugCommandIssue[];
}

function issue(code: DebugCommandIssue['code'], message: string): DebugCommandIssue {
  return { code, message };
}

/**
 * Evaluate one command against the session context. Fail-closed:
 * anything the context does not affirm (launch config, capability,
 * editor focus) refuses by name instead of assuming.
 */
export function evaluateDebugCommand(
  id: string,
  context: DebugCommandContext,
): DebugCommandAvailability | { command?: undefined; enabled: false; issues: DebugCommandIssue[] } {
  const command = BY_ID.get(id);
  if (!command) {
    return {
      enabled: false,
      issues: [issue('unknown-command', `unknown debug command: ${id}`)],
    };
  }
  const issues: DebugCommandIssue[] = [];
  const { phase } = context;
  switch (command.id) {
    case 'workbench.view.debug':
    case 'workbench.action.debug.configure':
      break;
    case 'workbench.action.debug.start':
    case 'workbench.action.debug.run':
    case 'workbench.action.debug.selectAndStart':
      if (phase !== 'inactive') {
        issues.push(
          issue(
            'session-not-inactive',
            `${command.title} needs no active session (phase: ${phase})`,
          ),
        );
      }
      if (command.id !== 'workbench.action.debug.selectAndStart' && !context.hasLaunchConfig) {
        issues.push(
          issue('no-launch-config', `${command.title} needs a selected launch configuration`),
        );
      }
      break;
    case 'workbench.action.debug.continue':
    case 'workbench.action.debug.stepOver':
    case 'workbench.action.debug.stepInto':
    case 'workbench.action.debug.stepOut':
      if (phase !== 'paused') {
        issues.push(
          issue('session-not-paused', `${command.title} needs a paused session (phase: ${phase})`),
        );
      }
      break;
    case 'workbench.action.debug.stepBack':
    case 'workbench.action.debug.reverseContinue':
      if (phase !== 'paused') {
        issues.push(
          issue('session-not-paused', `${command.title} needs a paused session (phase: ${phase})`),
        );
      }
      if (!context.supportsStepBack) {
        issues.push(
          issue(
            'step-back-unsupported',
            `${command.title} needs adapter capability supportsStepBack`,
          ),
        );
      }
      break;
    case 'workbench.action.debug.pause':
      if (phase !== 'running') {
        issues.push(
          issue('session-not-running', `Pause needs a running session (phase: ${phase})`),
        );
      }
      break;
    case 'workbench.action.debug.restart':
    case 'workbench.action.debug.stop':
      if (phase === 'inactive' || phase === 'stopping') {
        issues.push(
          issue('no-active-session', `${command.title} needs an active session (phase: ${phase})`),
        );
      }
      break;
    default:
      // Editor breakpoint commands.
      if (!context.editorFocused) {
        issues.push(issue('editor-not-focused', `${command.title} needs a focused editor`));
      }
      break;
  }
  return { command, enabled: issues.length === 0, issues };
}

export function debugCommandAvailability(context: DebugCommandContext): DebugCommandAvailability[] {
  return DEBUG_COMMANDS.map(
    (command) => evaluateDebugCommand(command.id, context) as DebugCommandAvailability,
  );
}

export function enabledDebugCommands(context: DebugCommandContext): DebugCommandDef[] {
  return debugCommandAvailability(context)
    .filter((entry) => entry.enabled)
    .map((entry) => entry.command);
}

export type DebugStepGranularity = 'statement' | 'line' | 'instruction';

export interface DebugCommandArgs {
  threadId?: number | undefined;
  granularity?: string | undefined;
  /** Stop: terminate the debuggee instead of only disconnecting. */
  terminateDebuggee?: boolean | undefined;
}

export type DebugCommandPlan =
  | { kind: 'workbench'; commandId: string }
  | { kind: 'launch'; commandId: string; noDebug: boolean; pickConfiguration: boolean }
  | {
      kind: 'dap';
      commandId: string;
      request: string;
      arguments: Record<string, unknown>;
      /** Restart without `supportsRestartRequest`: relaunch instead. */
      relaunchFallback?: boolean | undefined;
    };

const THREAD_COMMANDS = new Set([
  'workbench.action.debug.continue',
  'workbench.action.debug.pause',
  'workbench.action.debug.stepOver',
  'workbench.action.debug.stepInto',
  'workbench.action.debug.stepOut',
  'workbench.action.debug.stepBack',
  'workbench.action.debug.reverseContinue',
]);

const GRANULARITY_COMMANDS = new Set([
  'workbench.action.debug.stepOver',
  'workbench.action.debug.stepInto',
  'workbench.action.debug.stepBack',
]);

/**
 * Plan dispatching one command. A disabled command plans nothing —
 * the named refusals are the result, never a best-effort request.
 */
export function planDebugCommand(
  id: string,
  context: DebugCommandContext,
  args: DebugCommandArgs = {},
): { plan?: DebugCommandPlan | undefined; issues: DebugCommandIssue[] } {
  const availability = evaluateDebugCommand(id, context);
  if (!availability.enabled || !availability.command) {
    return { issues: availability.issues };
  }
  const command = availability.command;
  if (command.kind === 'workbench') {
    return { plan: { kind: 'workbench', commandId: command.id }, issues: [] };
  }
  if (command.kind === 'launch') {
    return {
      plan: {
        kind: 'launch',
        commandId: command.id,
        noDebug: command.id === 'workbench.action.debug.run',
        pickConfiguration: command.id === 'workbench.action.debug.selectAndStart',
      },
      issues: [],
    };
  }
  const issues: DebugCommandIssue[] = [];
  const dapArguments: Record<string, unknown> = {};
  if (THREAD_COMMANDS.has(command.id)) {
    if (typeof args.threadId !== 'number' || !Number.isInteger(args.threadId)) {
      issues.push(issue('missing-thread-id', `${command.title} needs an integer threadId`));
    } else {
      dapArguments.threadId = args.threadId;
    }
  }
  if (args.granularity !== undefined) {
    if (!GRANULARITY_COMMANDS.has(command.id)) {
      issues.push(issue('invalid-granularity', `${command.title} takes no step granularity`));
    } else if (!['statement', 'line', 'instruction'].includes(args.granularity)) {
      issues.push(issue('invalid-granularity', `unknown step granularity: ${args.granularity}`));
    } else {
      dapArguments.granularity = args.granularity;
    }
  }
  if (issues.length > 0) return { issues };

  if (command.id === 'workbench.action.debug.stop') {
    // VS Code prefers `terminate` when the adapter supports it and
    // the user asked to end the debuggee; otherwise `disconnect`.
    if (args.terminateDebuggee && context.supportsTerminateRequest) {
      return {
        plan: { kind: 'dap', commandId: command.id, request: 'terminate', arguments: {} },
        issues: [],
      };
    }
    return {
      plan: {
        kind: 'dap',
        commandId: command.id,
        request: 'disconnect',
        arguments: { terminateDebuggee: args.terminateDebuggee ?? false },
      },
      issues: [],
    };
  }
  if (command.id === 'workbench.action.debug.restart') {
    if (context.supportsRestartRequest) {
      return {
        plan: { kind: 'dap', commandId: command.id, request: 'restart', arguments: {} },
        issues: [],
      };
    }
    // No restart request support: VS Code disconnects and relaunches
    // with the same configuration — named, not silently faked.
    return {
      plan: {
        kind: 'dap',
        commandId: command.id,
        request: 'disconnect',
        arguments: { restart: true },
        relaunchFallback: true,
      },
      issues: [],
    };
  }
  return {
    plan: {
      kind: 'dap',
      commandId: command.id,
      request: command.dapRequest ?? command.id,
      arguments: dapArguments,
    },
    issues: [],
  };
}

const MODIFIER_ORDER = ['ctrl', 'cmd', 'alt', 'shift'] as const;

/**
 * Normalise a keybinding chord (`Shift+F5`, `cmd+shift+d`,
 * `mod+shift+f5`) to canonical modifier order, lower-case.
 * `mod` resolves per platform. Returns undefined for junk.
 */
export function normaliseDebugKeybinding(
  key: string,
  platform: 'mac' | 'other' = 'other',
): string | undefined {
  const parts = key
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
  if (parts.length === 0) return undefined;
  const modifiers = new Set<string>();
  let main: string | undefined;
  for (const part of parts) {
    const resolved =
      part === 'mod'
        ? platform === 'mac'
          ? 'cmd'
          : 'ctrl'
        : part === 'control'
          ? 'ctrl'
          : part === 'command' || part === 'meta'
            ? 'cmd'
            : part === 'option'
              ? 'alt'
              : part;
    if ((MODIFIER_ORDER as readonly string[]).includes(resolved)) {
      modifiers.add(resolved);
    } else if (main === undefined) {
      main = resolved;
    } else {
      return undefined;
    }
  }
  if (main === undefined) return undefined;
  const ordered = MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, main].join('+');
}

export interface DebugKeybindingEntry {
  commandId: string;
  key: string;
  when: string;
}

/** Stock keybindings for one platform, for keymap data. */
export function debugKeybindings(platform: 'mac' | 'other' = 'other'): DebugKeybindingEntry[] {
  const entries: DebugKeybindingEntry[] = [];
  for (const command of DEBUG_COMMANDS) {
    const raw =
      platform === 'mac' ? (command.macKeybinding ?? command.keybinding) : command.keybinding;
    if (!raw) continue;
    const key = normaliseDebugKeybinding(raw, platform);
    if (key) entries.push({ commandId: command.id, key, when: command.when });
  }
  return entries;
}

/**
 * Resolve a pressed key against the context: exactly the enabled
 * command bound to it, a named conflict when several enabled
 * commands claim it, or `unbound-key` when none does. F5 resolves
 * to Start while inactive and Continue while paused.
 */
export function resolveDebugKeybinding(
  key: string,
  context: DebugCommandContext,
  platform: 'mac' | 'other' = 'other',
): { command?: DebugCommandDef | undefined; issues: DebugCommandIssue[] } {
  const normalised = normaliseDebugKeybinding(key, platform);
  if (!normalised) {
    return { issues: [issue('unbound-key', `unparseable keybinding: ${key}`)] };
  }
  const bound = debugKeybindings(platform).filter((entry) => entry.key === normalised);
  const enabled = bound.filter((entry) => evaluateDebugCommand(entry.commandId, context).enabled);
  if (enabled.length === 1) {
    return { command: BY_ID.get(enabled[0]?.commandId ?? ''), issues: [] };
  }
  if (enabled.length > 1) {
    return {
      issues: [
        issue(
          'keybinding-conflict',
          `${normalised} is claimed by enabled commands: ${enabled.map((entry) => entry.commandId).join(', ')}`,
        ),
      ],
    };
  }
  return {
    issues: [
      issue(
        'unbound-key',
        bound.length > 0
          ? `${normalised} is bound (${bound.map((entry) => entry.commandId).join(', ')}) but not enabled in phase ${context.phase}`
          : `${normalised} has no debug command binding`,
      ),
    ],
  };
}
