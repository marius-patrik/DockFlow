/**
 * Debug toolbar (VS Code parity §12, PLAN 45): the floating debug
 * toolbar's action model — continue/pause, step over/into/out,
 * step back, restart, stop, disconnect — plus which actions are
 * enabled for a session state and adapter capabilities, the adapter
 * request each action maps to, and drag-position clamping.
 * Pure, shared client/server; rendering the floating toolbar and
 * sending requests to a debug adapter remain.
 *
 * Fail-closed: an action that is not valid for the current session
 * state (stepping while running, continuing while inactive, restart
 * when the adapter cannot restart) is reported with a named refusal,
 * never silently sent. Stop means terminate when the adapter
 * supports it and the session was launched, otherwise disconnect —
 * VS Code's stop button semantics.
 */

export type DebugSessionState =
  'inactive' | 'starting' | 'running' | 'paused' | 'stopping' | 'terminated';

export type DebugToolbarActionId =
  | 'continue'
  | 'pause'
  | 'step-over'
  | 'step-into'
  | 'step-out'
  | 'step-back'
  | 'reverse-continue'
  | 'restart'
  | 'stop'
  | 'disconnect';

export interface DebugAdapterCapabilities {
  supportsStepBack?: boolean | undefined;
  supportsRestartRequest?: boolean | undefined;
  supportsTerminateRequest?: boolean | undefined;
  supportsPauseRequest?: boolean | undefined;
  /** Restart via relaunching the launch config when no restart request. */
  canRelaunch?: boolean | undefined;
}

export interface DebugToolbarContext {
  state: DebugSessionState;
  capabilities?: DebugAdapterCapabilities | undefined;
  /** 'launch' sessions can be terminated; 'attach' disconnects. */
  request?: 'launch' | 'attach' | undefined;
  /** Focused thread for stepping/continue; required while paused. */
  threadId?: number | undefined;
  /** Show reverse-debug actions (step back / reverse continue). */
  showReverse?: boolean | undefined;
}

export interface DebugToolbarAction {
  id: DebugToolbarActionId;
  title: string;
  /** Codicon name VS Code uses for the action. */
  icon: string;
  keybinding?: string | undefined;
  enabled: boolean;
  /** Why disabled, when disabled; absent when enabled. */
  disabledReason?: string | undefined;
}

const ACTION_META: Record<
  DebugToolbarActionId,
  { title: string; icon: string; keybinding?: string }
> = {
  continue: { title: 'Continue', icon: 'debug-continue', keybinding: 'F5' },
  pause: { title: 'Pause', icon: 'debug-pause', keybinding: 'F6' },
  'step-over': { title: 'Step Over', icon: 'debug-step-over', keybinding: 'F10' },
  'step-into': { title: 'Step Into', icon: 'debug-step-into', keybinding: 'F11' },
  'step-out': { title: 'Step Out', icon: 'debug-step-out', keybinding: 'Shift+F11' },
  'step-back': { title: 'Step Back', icon: 'debug-step-back' },
  'reverse-continue': { title: 'Reverse Continue', icon: 'debug-reverse-continue' },
  restart: { title: 'Restart', icon: 'debug-restart', keybinding: 'Ctrl+Shift+F5' },
  stop: { title: 'Stop', icon: 'debug-stop', keybinding: 'Shift+F5' },
  disconnect: { title: 'Disconnect', icon: 'debug-disconnect', keybinding: 'Shift+F5' },
};

function disabledReason(
  id: DebugToolbarActionId,
  context: DebugToolbarContext,
): string | undefined {
  const caps = context.capabilities ?? {};
  const { state } = context;
  if (state === 'inactive' || state === 'terminated') return 'No active debug session';
  if (state === 'starting') return 'Debug session is still starting';
  if (state === 'stopping') return 'Debug session is stopping';
  switch (id) {
    case 'continue':
      return state === 'paused' ? undefined : 'Session is not paused';
    case 'pause':
      if (state !== 'running') return 'Session is not running';
      return caps.supportsPauseRequest === false ? 'Adapter does not support pause' : undefined;
    case 'step-over':
    case 'step-into':
    case 'step-out':
      return state === 'paused' ? undefined : 'Session is not paused';
    case 'step-back':
    case 'reverse-continue':
      if (!caps.supportsStepBack) return 'Adapter does not support step back';
      return state === 'paused' ? undefined : 'Session is not paused';
    case 'restart':
      return caps.supportsRestartRequest || caps.canRelaunch
        ? undefined
        : 'Adapter cannot restart and relaunch is unavailable';
    case 'stop':
    case 'disconnect':
      return undefined;
  }
}

/**
 * Toolbar actions in VS Code order for a session context. Continue
 * and pause share one slot (pause while running, continue while
 * paused); stop and disconnect share one slot (disconnect for
 * attach sessions). Reverse actions appear only when requested.
 */
export function debugToolbarActions(context: DebugToolbarContext): DebugToolbarAction[] {
  const ids: DebugToolbarActionId[] = [
    context.state === 'running' ? 'pause' : 'continue',
    'step-over',
    'step-into',
    'step-out',
  ];
  if (context.showReverse) ids.push('step-back', 'reverse-continue');
  ids.push('restart', context.request === 'attach' ? 'disconnect' : 'stop');
  return ids.map((id) => {
    const reason = disabledReason(id, context);
    const meta = ACTION_META[id];
    return {
      id,
      title: meta.title,
      icon: meta.icon,
      ...(meta.keybinding ? { keybinding: meta.keybinding } : {}),
      enabled: reason === undefined,
      ...(reason ? { disabledReason: reason } : {}),
    };
  });
}

export type DebugRequestPlan =
  | {
      ok: true;
      /** Debug Adapter Protocol request command. */
      command: string;
      arguments: Record<string, unknown>;
      /** Session state expected once the request is acknowledged. */
      nextState: DebugSessionState;
    }
  | { ok: false; code: string; message: string };

const THREAD_COMMANDS: Partial<Record<DebugToolbarActionId, string>> = {
  continue: 'continue',
  pause: 'pause',
  'step-over': 'next',
  'step-into': 'stepIn',
  'step-out': 'stepOut',
  'step-back': 'stepBack',
  'reverse-continue': 'reverseContinue',
};

/**
 * Plan the adapter request for a toolbar action, fail-closed:
 * disabled actions and thread actions without a focused thread
 * refuse by name instead of producing a request.
 */
export function planDebugToolbarAction(
  id: DebugToolbarActionId,
  context: DebugToolbarContext,
): DebugRequestPlan {
  const reason = disabledReason(id, context);
  if (reason) {
    return { ok: false, code: 'action-disabled', message: `${ACTION_META[id].title}: ${reason}` };
  }
  const threadCommand = THREAD_COMMANDS[id];
  if (threadCommand) {
    if (context.threadId === undefined || !Number.isInteger(context.threadId)) {
      return {
        ok: false,
        code: 'missing-thread',
        message: `${ACTION_META[id].title} needs a focused thread`,
      };
    }
    return {
      ok: true,
      command: threadCommand,
      arguments: { threadId: context.threadId },
      nextState: id === 'pause' ? 'paused' : 'running',
    };
  }
  const caps = context.capabilities ?? {};
  switch (id) {
    case 'restart':
      return caps.supportsRestartRequest
        ? { ok: true, command: 'restart', arguments: {}, nextState: 'starting' }
        : { ok: true, command: 'relaunch', arguments: {}, nextState: 'starting' };
    case 'stop':
      return caps.supportsTerminateRequest
        ? {
            ok: true,
            command: 'terminate',
            arguments: { restart: false },
            nextState: 'stopping',
          }
        : {
            ok: true,
            command: 'disconnect',
            arguments: { terminateDebuggee: true },
            nextState: 'stopping',
          };
    case 'disconnect':
      return {
        ok: true,
        command: 'disconnect',
        arguments: { terminateDebuggee: false },
        nextState: 'stopping',
      };
    default:
      return { ok: false, code: 'unknown-action', message: `Unknown action: ${id}` };
  }
}

export interface ToolbarPosition {
  x: number;
  y: number;
}

export interface ToolbarBounds {
  width: number;
  height: number;
  toolbarWidth: number;
  toolbarHeight: number;
  /** Minimum distance kept from each edge. Default 4. */
  margin?: number | undefined;
}

/** Default floating position: horizontally centred near the top. */
export function defaultToolbarPosition(bounds: ToolbarBounds): ToolbarPosition {
  return clampToolbarPosition(
    { x: (bounds.width - bounds.toolbarWidth) / 2, y: bounds.margin ?? 4 },
    bounds,
  );
}

/**
 * Clamp a dragged/persisted toolbar position inside the workbench.
 * Non-finite coordinates fall back to the default position; a
 * toolbar larger than the bounds pins to the margin edge.
 */
export function clampToolbarPosition(
  position: ToolbarPosition,
  bounds: ToolbarBounds,
): ToolbarPosition {
  const margin = Math.max(0, bounds.margin ?? 4);
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return {
      x: Math.max(margin, (bounds.width - bounds.toolbarWidth) / 2),
      y: margin,
    };
  }
  const maxX = Math.max(margin, bounds.width - bounds.toolbarWidth - margin);
  const maxY = Math.max(margin, bounds.height - bounds.toolbarHeight - margin);
  return {
    x: Math.min(Math.max(position.x, margin), maxX),
    y: Math.min(Math.max(position.y, margin), maxY),
  };
}

/** Normalise a persisted position value; null when unusable. */
export function normalizeToolbarPosition(raw: unknown): ToolbarPosition | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y } = raw as Record<string, unknown>;
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}
