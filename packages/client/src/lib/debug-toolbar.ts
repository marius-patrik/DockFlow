/**
 * Debug toolbar (VS Code parity §12, PLAN 48): the engine behind the
 * floating debug toolbar — which buttons exist, which are enabled for
 * the session state, what DAP request a press dispatches, and where a
 * dragged toolbar may sit. Pure, shared client/server; rendering the
 * toolbar, its theme colours and speaking DAP remain.
 *
 * Fail-closed with named refusals: stepping while running, continuing
 * while not paused, restarting an adapter without restart support and
 * acting with no session are refused by name, never sent to the
 * adapter to fail there. A persisted drag position that no longer fits
 * the viewport is clamped back inside, never left off-screen.
 */

export type DebugSessionState = 'starting' | 'running' | 'paused' | 'stopped';

export type ToolbarAction =
  'continue' | 'pause' | 'stepOver' | 'stepInto' | 'stepOut' | 'restart' | 'stop' | 'disconnect';

/** Where the toolbar is placed; mirrors the `debug.toolBarLocation` values. */
export type ToolbarLocation = 'floating' | 'docked' | 'commandCenter' | 'hidden';

export interface ToolbarSession {
  id: string;
  state: DebugSessionState;
  /** Attach sessions disconnect; launch sessions stop (terminate). */
  request: 'launch' | 'attach';
  /** Adapter capability: DAP `supportsRestartRequest`. */
  supportsRestart?: boolean | undefined;
  /** Adapter capability: DAP `supportsTerminateRequest`. */
  supportsTerminate?: boolean | undefined;
  /** Thread the stepping/continue requests target, when known. */
  threadId?: number | undefined;
}

export interface ToolbarButton {
  action: ToolbarAction;
  enabled: boolean;
  /** Why the button is disabled; absent when enabled. */
  disabledReason?: ToolbarRefusal | undefined;
}

export type ToolbarRefusal =
  | 'no-session'
  | 'session-stopped'
  | 'not-paused'
  | 'not-running'
  | 'restart-unsupported'
  | 'missing-thread';

export interface ToolbarPlan {
  visible: boolean;
  location: ToolbarLocation;
  sessionId: string | null;
  buttons: ToolbarButton[];
}

/**
 * Pick the session the toolbar controls when several run: a paused
 * session wins (it is the one waiting on the user), then a running
 * one, then a starting one; stopped sessions never own the toolbar.
 * Ties keep input order, so the earliest-started session wins.
 */
export function chooseToolbarSession(sessions: readonly ToolbarSession[]): ToolbarSession | null {
  const rank: Record<DebugSessionState, number> = {
    paused: 0,
    running: 1,
    starting: 2,
    stopped: 3,
  };
  let best: ToolbarSession | null = null;
  for (const session of sessions) {
    if (session.state === 'stopped') continue;
    if (best === null || rank[session.state] < rank[best.state]) best = session;
  }
  return best;
}

function refusalFor(action: ToolbarAction, session: ToolbarSession): ToolbarRefusal | null {
  if (session.state === 'stopped') return 'session-stopped';
  switch (action) {
    case 'continue':
    case 'stepOver':
    case 'stepInto':
    case 'stepOut':
      return session.state === 'paused' ? null : 'not-paused';
    case 'pause':
      return session.state === 'running' ? null : 'not-running';
    case 'restart':
      return session.supportsRestart === true ? null : 'restart-unsupported';
    case 'stop':
    case 'disconnect':
      return null;
  }
}

/**
 * Plan the toolbar for a session (or none). The primary slot swaps
 * Continue/Pause with the state, as VS Code does; the end slot is
 * Stop for launch sessions and Disconnect for attach sessions.
 * Stepping buttons stay visible but disabled while running, so the
 * toolbar does not change width as the debuggee pauses and resumes.
 */
export function planToolbar(
  session: ToolbarSession | null,
  location: ToolbarLocation = 'floating',
): ToolbarPlan {
  if (session === null || session.state === 'stopped') {
    return { visible: false, location, sessionId: null, buttons: [] };
  }
  const actions: ToolbarAction[] = [
    session.state === 'paused' ? 'continue' : 'pause',
    'stepOver',
    'stepInto',
    'stepOut',
    'restart',
    session.request === 'attach' ? 'disconnect' : 'stop',
  ];
  return {
    visible: location !== 'hidden',
    location,
    sessionId: session.id,
    buttons: actions.map((action) => {
      const reason = refusalFor(action, session);
      return reason === null
        ? { action, enabled: true }
        : { action, enabled: false, disabledReason: reason };
    }),
  };
}

export interface ToolbarDispatch {
  /** DAP request name to send. */
  request: string;
  arguments: Record<string, unknown>;
}

export type ToolbarActionPlan =
  { ok: true; dispatch: ToolbarDispatch } | { ok: false; reason: ToolbarRefusal };

const THREAD_REQUESTS: Partial<Record<ToolbarAction, string>> = {
  continue: 'continue',
  pause: 'pause',
  stepOver: 'next',
  stepInto: 'stepIn',
  stepOut: 'stepOut',
};

/**
 * Plan one toolbar press as a DAP request. Thread-targeted requests
 * refuse without a thread id rather than guessing thread 1. Stop
 * prefers `terminate` when the adapter supports it and falls back to
 * `disconnect` (which ends the session either way); disconnect always
 * leaves the debuggee running.
 */
export function planToolbarAction(
  action: ToolbarAction,
  session: ToolbarSession | null,
): ToolbarActionPlan {
  if (session === null) return { ok: false, reason: 'no-session' };
  const refusal = refusalFor(action, session);
  if (refusal !== null) return { ok: false, reason: refusal };

  const threadRequest = THREAD_REQUESTS[action];
  if (threadRequest !== undefined) {
    if (session.threadId === undefined || !Number.isInteger(session.threadId)) {
      return { ok: false, reason: 'missing-thread' };
    }
    return {
      ok: true,
      dispatch: { request: threadRequest, arguments: { threadId: session.threadId } },
    };
  }
  switch (action) {
    case 'restart':
      return { ok: true, dispatch: { request: 'restart', arguments: {} } };
    case 'disconnect':
      return {
        ok: true,
        dispatch: { request: 'disconnect', arguments: { terminateDebuggee: false } },
      };
    case 'stop':
      return session.supportsTerminate === true
        ? { ok: true, dispatch: { request: 'terminate', arguments: {} } }
        : {
            ok: true,
            dispatch: { request: 'disconnect', arguments: { terminateDebuggee: true } },
          };
    default:
      return { ok: false, reason: 'no-session' };
  }
}

/** Toolbar top-left corner, in CSS pixels within the workbench. */
export interface ToolbarPosition {
  x: number;
  y: number;
}

export interface ToolbarViewport {
  width: number;
  height: number;
  toolbarWidth: number;
  toolbarHeight: number;
  /** Minimum gap kept between the toolbar and every viewport edge. */
  margin?: number | undefined;
}

const DEFAULT_MARGIN = 8;

/** VS Code's resting spot: centred horizontally, just below the title bar. */
export function defaultToolbarPosition(viewport: ToolbarViewport): ToolbarPosition {
  return clampToolbarPosition(
    { x: (viewport.width - viewport.toolbarWidth) / 2, y: DEFAULT_MARGIN },
    viewport,
  );
}

/**
 * Clamp a position so the whole toolbar stays inside the viewport
 * (with margin). A viewport smaller than the toolbar pins it to the
 * margin corner instead of producing a negative range. Non-finite
 * coordinates fall back to the default position.
 */
export function clampToolbarPosition(
  position: ToolbarPosition,
  viewport: ToolbarViewport,
): ToolbarPosition {
  const margin = viewport.margin ?? DEFAULT_MARGIN;
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return {
      x: Math.max(margin, (viewport.width - viewport.toolbarWidth) / 2),
      y: margin,
    };
  }
  const maxX = Math.max(margin, viewport.width - viewport.toolbarWidth - margin);
  const maxY = Math.max(margin, viewport.height - viewport.toolbarHeight - margin);
  return {
    x: Math.min(Math.max(position.x, margin), maxX),
    y: Math.min(Math.max(position.y, margin), maxY),
  };
}

/**
 * Snap a dragged position to the horizontal centre or a viewport edge
 * when within `threshold` pixels, so the toolbar can be parked neatly
 * without pixel-hunting. Snapping never moves it out of the viewport.
 */
export function snapToolbarPosition(
  position: ToolbarPosition,
  viewport: ToolbarViewport,
  threshold = 12,
): ToolbarPosition {
  const margin = viewport.margin ?? DEFAULT_MARGIN;
  const clamped = clampToolbarPosition(position, viewport);
  const centreX = (viewport.width - viewport.toolbarWidth) / 2;
  const snapX = (value: number, target: number) =>
    Math.abs(value - target) <= threshold ? target : value;
  return clampToolbarPosition(
    {
      x: snapX(snapX(clamped.x, centreX), margin),
      y: snapX(clamped.y, margin),
    },
    viewport,
  );
}

export interface ToolbarDrag {
  /** Position when the drag began; cancelling restores it. */
  origin: ToolbarPosition;
  /** Pointer offset inside the toolbar, kept fixed while dragging. */
  grabOffset: ToolbarPosition;
  current: ToolbarPosition;
}

/** Begin a drag; null when the grab point is outside the toolbar. */
export function beginToolbarDrag(
  position: ToolbarPosition,
  pointer: ToolbarPosition,
  viewport: ToolbarViewport,
): ToolbarDrag | null {
  const grabOffset = { x: pointer.x - position.x, y: pointer.y - position.y };
  if (
    grabOffset.x < 0 ||
    grabOffset.y < 0 ||
    grabOffset.x > viewport.toolbarWidth ||
    grabOffset.y > viewport.toolbarHeight
  ) {
    return null;
  }
  return { origin: position, grabOffset, current: position };
}

/** Move a drag to a new pointer location, clamped and snapped. */
export function moveToolbarDrag(
  drag: ToolbarDrag,
  pointer: ToolbarPosition,
  viewport: ToolbarViewport,
): ToolbarDrag {
  return {
    ...drag,
    current: snapToolbarPosition(
      { x: pointer.x - drag.grabOffset.x, y: pointer.y - drag.grabOffset.y },
      viewport,
    ),
  };
}

/** End a drag: the dropped position, or the origin when cancelled. */
export function endToolbarDrag(drag: ToolbarDrag, cancelled = false): ToolbarPosition {
  return cancelled ? drag.origin : drag.current;
}

/** Serialise a position for persistence across sessions. */
export function serializeToolbarPosition(position: ToolbarPosition): string {
  return JSON.stringify({ x: Math.round(position.x), y: Math.round(position.y) });
}

/**
 * Parse a persisted position, clamped into the current viewport (the
 * window may have shrunk since it was saved). Anything unparseable
 * yields the default position, never a guess.
 */
export function parseToolbarPosition(
  text: string | null | undefined,
  viewport: ToolbarViewport,
): ToolbarPosition {
  if (!text) return defaultToolbarPosition(viewport);
  try {
    const value: unknown = JSON.parse(text);
    if (
      typeof value === 'object' &&
      value !== null &&
      'x' in value &&
      'y' in value &&
      typeof value.x === 'number' &&
      typeof value.y === 'number'
    ) {
      return clampToolbarPosition({ x: value.x, y: value.y }, viewport);
    }
  } catch {
    // Fall through to the default position.
  }
  return defaultToolbarPosition(viewport);
}
