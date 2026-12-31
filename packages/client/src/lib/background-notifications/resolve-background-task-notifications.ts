import { resolveAgentNotification } from '@dockflow/plugin-agent/functions/agent-notifications/resolve-agent-notification';

/**
 * Non-ACP background task completion (UX §13): a server job the user
 * started (video convert/record/stream, …) finishing is worth a
 * deep-link toast only on the observed transition out of an active
 * state, and only when the user is not already looking at its panel —
 * the same away rule agent turns use. Fail-closed: a job first seen
 * already finished, an unknown status, a missing label or panel, a
 * user-cancelled job, and watching the panel all notify nothing, so
 * mounting a panel never replays history into the bell. Success is
 * transient; failure carries no timeout because its toast action
 * (open the panel, retry there) makes it a decision the inbox keeps
 * until taken. Category/quiet-hours preferences still gate the toast
 * at the one toast manager, so this stays configurable through the
 * existing notification preferences with no extra setting.
 */

export interface BackgroundTaskSnapshot {
  id: string;
  label: string;
  status: string;
  panelId: string;
  /** Extra context for the toast description (output path, error). */
  detail?: string | undefined;
}

export interface BackgroundTaskNotification {
  id: string;
  label: string;
  panelId: string;
  detail?: string | undefined;
  outcome: 'done' | 'failed';
  type: 'success' | 'error';
  /** Milliseconds before auto-dismiss; undefined waits for the user. */
  timeoutMs: number | undefined;
}

const ACTIVE_STATUSES = new Set(['queued', 'running', 'waiting', 'working']);

export function resolveBackgroundTaskNotifications(input: {
  previous: ReadonlyMap<string, string>;
  current: readonly BackgroundTaskSnapshot[];
  documentHidden: boolean;
  activePanelId: string | null;
  enabled?: boolean | undefined;
}): BackgroundTaskNotification[] {
  const notifications: BackgroundTaskNotification[] = [];
  for (const task of input.current) {
    if (!task.id || !task.label.trim() || !task.panelId) continue;
    const before = input.previous.get(task.id);
    if (before === undefined || !ACTIVE_STATUSES.has(before)) continue;
    if (task.status !== 'done' && task.status !== 'failed') continue;
    const away = resolveAgentNotification({
      kind: 'complete',
      documentHidden: input.documentHidden,
      panelActive: input.activePanelId === task.panelId,
      enabled: input.enabled,
    });
    if (!away) continue;
    const failed = task.status === 'failed';
    notifications.push({
      id: task.id,
      label: task.label,
      panelId: task.panelId,
      ...(task.detail ? { detail: task.detail } : {}),
      outcome: failed ? 'failed' : 'done',
      type: failed ? 'error' : 'success',
      timeoutMs: failed ? undefined : away.timeoutMs,
    });
  }
  return notifications;
}
