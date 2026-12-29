/**
 * When an agent turn finishing (or asking permission) is worth a toast
 * (UX §13): only when the user is not already looking at the Agent
 * panel — a hidden window or a different active panel. A completion is
 * transient even though it carries an Open action; a permission
 * request waits (no timeout) because the agent is paused on it.
 */
export type AgentNotificationKind = 'complete' | 'permission';

export interface AgentNotificationDecision {
  type: 'success' | 'warning';
  /** Milliseconds before auto-dismiss; undefined waits for the user. */
  timeoutMs: number | undefined;
}

export function resolveAgentNotification(input: {
  kind: AgentNotificationKind;
  documentHidden: boolean;
  panelActive: boolean;
  /** `general.backgroundTaskNotifications`; absent = on (stock). */
  enabled?: boolean | undefined;
}): AgentNotificationDecision | null {
  if (input.enabled === false) return null;
  if (!input.documentHidden && input.panelActive) return null;
  if (input.kind === 'permission') return { type: 'warning', timeoutMs: undefined };
  return { type: 'success', timeoutMs: 8000 };
}
