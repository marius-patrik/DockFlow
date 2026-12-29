/**
 * When background work finishing (or asking permission) is worth a
 * toast (UX §13): only when the user is not already looking at the
 * surface that ran it — a hidden window or a different active panel.
 * Watching the panel is its own notification.
 *
 * Outcomes: a completion is transient even though it carries an Open
 * deep link; a failure stays longer; a permission request waits (no
 * timeout) because the work is paused on the user. Callers that run
 * frequent short work (terminal commands) pass `durationMs`, and the
 * user's long-task threshold (`minDurationMs`, 0 = every run) keeps
 * quick runs silent. Agent turns and permission requests pass no
 * duration: they always notify when the user is away.
 */
export type BackgroundTaskOutcome = 'complete' | 'failed' | 'permission';

export interface BackgroundNotificationDecision {
  type: 'success' | 'error' | 'warning';
  /** Milliseconds before auto-dismiss; undefined waits for the user. */
  timeoutMs: number | undefined;
}

export function resolveBackgroundNotification(input: {
  outcome: BackgroundTaskOutcome;
  enabled: boolean;
  documentHidden: boolean;
  panelActive: boolean;
  durationMs?: number | undefined;
  minDurationMs?: number | undefined;
}): BackgroundNotificationDecision | null {
  if (!input.enabled) return null;
  if (!input.documentHidden && input.panelActive) return null;
  if (
    input.outcome !== 'permission' &&
    input.durationMs !== undefined &&
    input.minDurationMs !== undefined &&
    input.durationMs < input.minDurationMs
  ) {
    return null;
  }
  if (input.outcome === 'permission') return { type: 'warning', timeoutMs: undefined };
  if (input.outcome === 'failed') return { type: 'error', timeoutMs: 12000 };
  return { type: 'success', timeoutMs: 8000 };
}
