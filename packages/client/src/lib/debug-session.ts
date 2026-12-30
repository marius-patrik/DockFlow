/**
 * Debug session + floating toolbar (VS Code parity §12): the pure
 * session state machine behind the debug toolbar — continue/pause,
 * step over/into/out, restart, stop — plus clamping the toolbar's
 * dragged position inside the viewport. Pure, shared client/server;
 * sending requests to a debug adapter, the Run and Debug view and
 * keybindings remain.
 *
 * Fail-closed: an event that does not fit the current status (step
 * while running, continue while running, stop with no session, start
 * while a session is active) is refused by name and leaves the state
 * untouched, so a double-click or a stale adapter event can never
 * wedge the toolbar into an impossible state. Action ids carry the
 * VS Code command ids (`workbench.action.debug.*`) so the eventual
 * command/keybinding wiring binds to these, not to new names.
 */

export type DebugSessionStatus =
  'inactive' | 'starting' | 'running' | 'paused' | 'stopping' | 'terminated';

export type DebugPauseReason = 'breakpoint' | 'step' | 'exception' | 'pause' | 'entry';

export interface DebugSessionState {
  status: DebugSessionStatus;
  /** Launch/compound name the session was started from. */
  configurationName?: string | undefined;
  /** Why execution stopped; set only while paused. */
  pauseReason?: DebugPauseReason | undefined;
}

export type DebugSessionEvent =
  | { type: 'start'; configurationName: string }
  | { type: 'started' }
  | { type: 'paused'; reason?: DebugPauseReason | undefined }
  | { type: 'continue' }
  | { type: 'pause' }
  | { type: 'stepOver' }
  | { type: 'stepInto' }
  | { type: 'stepOut' }
  | { type: 'restart' }
  | { type: 'stop' }
  | { type: 'terminated' };

export interface DebugSessionTransition {
  state: DebugSessionState;
  accepted: boolean;
  /** Named refusal when `accepted` is false; state is then unchanged. */
  refusal?:
    | 'missing-configuration'
    | 'already-active'
    | 'not-starting'
    | 'not-running'
    | 'not-paused'
    | 'not-active'
    | undefined;
}

const ACTIVE: ReadonlySet<DebugSessionStatus> = new Set([
  'starting',
  'running',
  'paused',
  'stopping',
]);

function refuse(
  state: DebugSessionState,
  refusal: NonNullable<DebugSessionTransition['refusal']>,
): DebugSessionTransition {
  return { state, accepted: false, refusal };
}

function accept(state: DebugSessionState): DebugSessionTransition {
  return { state, accepted: true };
}

/**
 * Apply one toolbar intent or adapter lifecycle event. Stepping and
 * continuing move paused -> running until the adapter reports the
 * next stop as a `paused` event; `terminated` is accepted from any
 * active status because a debuggee can exit on its own.
 */
export function applyDebugSessionEvent(
  state: DebugSessionState,
  event: DebugSessionEvent,
): DebugSessionTransition {
  switch (event.type) {
    case 'start': {
      if (!event.configurationName.trim()) return refuse(state, 'missing-configuration');
      if (ACTIVE.has(state.status)) return refuse(state, 'already-active');
      return accept({ status: 'starting', configurationName: event.configurationName });
    }
    case 'started': {
      if (state.status !== 'starting') return refuse(state, 'not-starting');
      return accept({ status: 'running', configurationName: state.configurationName });
    }
    case 'paused': {
      // stopOnEntry pauses straight out of starting; a step/breakpoint
      // stop arrives while running.
      if (state.status !== 'running' && state.status !== 'starting') {
        return refuse(state, 'not-running');
      }
      return accept({
        status: 'paused',
        configurationName: state.configurationName,
        pauseReason: event.reason ?? 'pause',
      });
    }
    case 'continue':
    case 'stepOver':
    case 'stepInto':
    case 'stepOut': {
      if (state.status !== 'paused') return refuse(state, 'not-paused');
      return accept({ status: 'running', configurationName: state.configurationName });
    }
    case 'pause': {
      if (state.status !== 'running') return refuse(state, 'not-running');
      return accept({
        status: 'paused',
        configurationName: state.configurationName,
        pauseReason: 'pause',
      });
    }
    case 'restart': {
      if (state.status !== 'running' && state.status !== 'paused') {
        return refuse(state, 'not-active');
      }
      return accept({ status: 'starting', configurationName: state.configurationName });
    }
    case 'stop': {
      if (!ACTIVE.has(state.status) || state.status === 'stopping') {
        return refuse(state, 'not-active');
      }
      return accept({ status: 'stopping', configurationName: state.configurationName });
    }
    case 'terminated': {
      if (!ACTIVE.has(state.status)) return refuse(state, 'not-active');
      return accept({ status: 'terminated', configurationName: state.configurationName });
    }
  }
}

export type DebugToolbarActionId =
  'continue' | 'pause' | 'stepOver' | 'stepInto' | 'stepOut' | 'restart' | 'stop';

export interface DebugToolbarAction {
  id: DebugToolbarActionId;
  /** VS Code command id this action binds to. */
  commandId: string;
  label: string;
  enabled: boolean;
}

/**
 * Toolbar actions in VS Code order for a session status. No session
 * (inactive/terminated) yields no actions — the floating toolbar is
 * hidden. Continue and Pause are one slot, as in VS Code.
 */
export function debugToolbarActions(status: DebugSessionStatus): DebugToolbarAction[] {
  if (status === 'inactive' || status === 'terminated') return [];
  const paused = status === 'paused';
  const running = status === 'running';
  const live = running || paused;
  return [
    paused
      ? {
          id: 'continue',
          commandId: 'workbench.action.debug.continue',
          label: 'Continue',
          enabled: true,
        }
      : {
          id: 'pause',
          commandId: 'workbench.action.debug.pause',
          label: 'Pause',
          enabled: running,
        },
    {
      id: 'stepOver',
      commandId: 'workbench.action.debug.stepOver',
      label: 'Step Over',
      enabled: paused,
    },
    {
      id: 'stepInto',
      commandId: 'workbench.action.debug.stepInto',
      label: 'Step Into',
      enabled: paused,
    },
    {
      id: 'stepOut',
      commandId: 'workbench.action.debug.stepOut',
      label: 'Step Out',
      enabled: paused,
    },
    {
      id: 'restart',
      commandId: 'workbench.action.debug.restart',
      label: 'Restart',
      enabled: live,
    },
    {
      id: 'stop',
      commandId: 'workbench.action.debug.stop',
      label: 'Stop',
      enabled: status !== 'stopping',
    },
  ];
}

export interface DebugToolbarPosition {
  x: number;
  y: number;
}

/**
 * Clamp a dragged/persisted floating-toolbar position so the whole
 * toolbar stays inside the viewport with `margin` to spare. Junk
 * coordinates (NaN/Infinity from a stale save) fall back to the
 * margin corner; a viewport too small for toolbar + margins centres
 * the toolbar on that axis instead of pushing it off-screen.
 */
export function clampDebugToolbarPosition(
  position: DebugToolbarPosition,
  viewport: { width: number; height: number },
  toolbar: { width: number; height: number },
  margin = 8,
): DebugToolbarPosition {
  const safeMargin = Number.isFinite(margin) && margin > 0 ? margin : 0;
  const clampAxis = (value: number, viewportSize: number, toolbarSize: number): number => {
    const high = viewportSize - toolbarSize - safeMargin;
    if (high < safeMargin) return Math.max(0, (viewportSize - toolbarSize) / 2);
    if (!Number.isFinite(value)) return safeMargin;
    return Math.min(Math.max(value, safeMargin), high);
  };
  return {
    x: clampAxis(position.x, viewport.width, toolbar.width),
    y: clampAxis(position.y, viewport.height, toolbar.height),
  };
}
